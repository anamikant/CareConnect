import pool from "../config/db.js";

// Helper: detect bookings table schema and relationships
async function getBookingSchemaMeta() {
  let connection = null;
  try {
    // Get a dedicated connection from the pool
    connection = await pool.getConnection();
    
    // Detect column presence
    const [cols] = await connection.query("SHOW COLUMNS FROM bookings");
    const colSet = new Set(cols.map((c) => c.Field));
    const hasResourceId = colSet.has("resource_id");
    const hasBookingDate = colSet.has("booking_date");
    const hasStartDate = colSet.has("start_date");
    const hasEndDate = colSet.has("end_date");
    const hasEmergencyContact = colSet.has("emergency_contact");

    // Detect provider_id foreign key target (users vs careproviders)
    const [fkRows] = await connection.query(`
      SELECT REFERENCED_TABLE_NAME
      FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'bookings'
        AND COLUMN_NAME = 'provider_id'
        AND REFERENCED_TABLE_NAME IS NOT NULL
      LIMIT 1
    `);
    const providerFk = fkRows?.[0]?.REFERENCED_TABLE_NAME || "careproviders";
    const providerIdIsUser = providerFk === "users";
    const providerIdIsCareprovider = providerFk === "careproviders" || !providerFk;

    return {
      hasResourceId,
      hasBookingDate,
      hasStartDate,
      hasEndDate,
      hasEmergencyContact,
      providerIdIsUser,
      providerIdIsCareprovider,
    };
  } catch (error) {
    console.error("Error detecting schema:", error);
    // Return default schema (assuming standard setup)
    return {
      hasResourceId: false,
      hasBookingDate: false,
      hasStartDate: true,
      hasEndDate: true,
      hasEmergencyContact: false,
      providerIdIsUser: false,
      providerIdIsCareprovider: true,
    };
  } finally {
    // Release the connection back to the pool
    if (connection) {
      connection.release();
    }
  }
}

// ================================
// Create booking (Seeker only)
// ================================
export async function createBooking(req, res) {
  let sql = "";
  let params = [];
  let connection = null;
  try {
    // Get a dedicated connection from the pool
    connection = await pool.getConnection();
    
    const { providerId, resourceId, bookingDate, endDate, specialInstructions, serviceAddress, totalAmount, emergencyContact } = req.body;

    // Validate required fields
    if (!providerId || !bookingDate) {
      return res.status(400).json({
        error: "Missing required fields",
        details: "providerId and bookingDate are required",
      });
    }

    const meta = await getBookingSchemaMeta();

    // Build dynamic columns
    const columns = ["seeker_id", "provider_id"];
    const values = [];

    // Use seeker_id from authenticated user
    values.push(req.user.userId); // seeker_id

    // For provider_id, use the caregiver ID directly
    // Since provider_id references careproviders.id, we use providerId as is
    values.push(providerId); // provider_id (careproviders.id)

    // Handle date columns based on schema
    if (meta.hasResourceId) {
      columns.push("resource_id");
      values.push(resourceId || providerId);
    }

    // Parse the booking date
    const parsedDate = new Date(bookingDate);
    if (isNaN(parsedDate.getTime())) {
      return res.status(400).json({
        error: "Invalid date format",
        details: "bookingDate must be a valid ISO date string",
      });
    }

    if (meta.hasBookingDate) {
      columns.push("booking_date");
      values.push(parsedDate);
    } else if (meta.hasStartDate && meta.hasEndDate) {
      // If no booking_date column, use start_date and end_date
      columns.push("start_date", "end_date");
      // Use provided endDate or default to 2 hours after start
      let parsedEndDate;
      if (endDate) {
        parsedEndDate = new Date(endDate);
        if (isNaN(parsedEndDate.getTime())) {
          parsedEndDate = new Date(parsedDate);
          parsedEndDate.setHours(parsedEndDate.getHours() + 2);
        }
      } else {
        parsedEndDate = new Date(parsedDate);
        parsedEndDate.setHours(parsedEndDate.getHours() + 2);
      }
      values.push(parsedDate, parsedEndDate);
    } else {
      throw new Error("Bookings table missing expected date columns");
    }
    
    // Add optional fields if provided
    if (totalAmount) {
      columns.push("total_amount");
      values.push(totalAmount);
    }
    
    if (specialInstructions) {
      columns.push("special_instructions");
      values.push(specialInstructions);
    }
    
    if (serviceAddress) {
      columns.push("service_address");
      values.push(serviceAddress);
    }
    
    if (emergencyContact && meta.hasEmergencyContact) {
      columns.push("emergency_contact");
      values.push(emergencyContact);
    }

    // Add status column if it exists
    const [cols] = await connection.query("SHOW COLUMNS FROM bookings");
    const colSet = new Set(cols.map((c) => c.Field));
    const hasStatus = colSet.has("status");
    const hasCreatedAt = colSet.has("created_at");

    if (hasStatus) {
      columns.push("status");
      values.push("pending");
    }

    // Build the SQL query
    const placeholders = columns.map(() => "?").join(", ");
    sql = `INSERT INTO bookings (${columns.join(", ")}) VALUES (${placeholders})`;
    params = values;

    console.log("Creating booking with SQL:", sql);
    console.log("Parameters:", params);

    // Begin transaction
    await connection.beginTransaction();
    
    // Execute the query
    const [result] = await connection.query(sql, params);
    
    // Commit the transaction
    await connection.commit();

    console.log("✅ Booking created successfully with ID:", result.insertId);
    console.log("Booking details - Seeker ID:", req.user.userId, "Provider ID:", providerId);

    res.status(201).json({
      message: "Booking created successfully (pending confirmation)",
      bookingId: result.insertId,
    });
  } catch (err) {
    console.error("❌ Create booking error:", err.message);
    console.error(err.stack);
    console.error("Failed SQL:", sql);
    console.error("Failed Params:", params);
    
    // Rollback transaction if there was an error
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackErr) {
        console.error("Rollback error:", rollbackErr.message);
      }
    }
    
    res.status(500).json({
      error: "Failed to create booking",
      details: err.message,
    });
  } finally {
    // Release the connection back to the pool
    if (connection) {
      connection.release();
    }
  }
}

// ================================
// Get all bookings for a Seeker
// ================================
export async function getSeekerBookings(req, res) {
  let connection = null;
  try {
    // Get a dedicated connection from the pool
    connection = await pool.getConnection();
    
    const meta = await getBookingSchemaMeta();

    // Build joins based on schema
    const dateExpr = meta.hasBookingDate
      ? "b.booking_date"
      : meta.hasStartDate
        ? "b.start_date"
        : "b.created_at";

    // Always join with careproviders using provider_id (our schema)
    const joinCareprovider = "JOIN careproviders cp ON b.provider_id = cp.id";
    
    // Join with users table to get provider user info
    const joinProviderUser = "JOIN users u ON cp.created_by = u.user_id";

    const sql = `
      SELECT
        b.id,
        b.status,
        b.provider_id,
        ${dateExpr} AS booking_date,
        ${meta.hasStartDate ? "b.start_date," : ""}
        ${meta.hasEndDate ? "b.end_date," : ""}
        b.total_amount,
        b.special_instructions,
        b.service_address,
        ${meta.hasEmergencyContact ? "b.emergency_contact," : ""}
        cp.name AS careprovider_name,
        cp.specialization,
        cp.hourly_rate,
        cp.address,
        cp.phone,
        cp.category,
        u.name AS provider_name,
        u.email AS provider_email
      FROM bookings b
      ${joinCareprovider}
      ${joinProviderUser}
      WHERE b.seeker_id = ?
      ORDER BY ${dateExpr} DESC
    `;

    console.log("Fetching seeker bookings with SQL:", sql);
    const [rows] = await connection.query(sql, [req.user.userId]);
    console.log("✅ Seeker bookings count:", rows.length);
    if (rows.length > 0) {
      console.log("First booking sample:", {
        id: rows[0].id,
        total_amount: rows[0].total_amount,
        hourly_rate: rows[0].hourly_rate,
        start_date: rows[0].start_date,
        end_date: rows[0].end_date
      });
    }

    res.json(rows);
  } catch (err) {
    console.error("❌ Get seeker bookings error:", err.message);
    res.status(500).json({
      error: "Failed to fetch bookings",
      details: err.message,
    });
  } finally {
    // Release the connection back to the pool
    if (connection) {
      connection.release();
    }
  }
}

// ================================
// Get all bookings for a Provider
// ================================
export async function getProviderBookings(req, res) {
  let connection = null;
  try {
    // Get a dedicated connection from the pool
    connection = await pool.getConnection();
    
    const meta = await getBookingSchemaMeta();
    const dateExpr = meta.hasBookingDate
      ? "b.booking_date"
      : meta.hasStartDate
        ? "b.start_date"
        : "b.created_at";

    let sql = "";
    let params = [];

    if (meta.providerIdIsUser) {
      // If provider_id references users table directly
      sql = `
        SELECT
          b.id,
          b.status,
          b.provider_id,
          ${dateExpr} AS booking_date,
          ${meta.hasStartDate ? "b.start_date," : ""}
          ${meta.hasEndDate ? "b.end_date," : ""}
          b.total_amount,
          b.special_instructions,
          b.service_address,
          ${meta.hasEmergencyContact ? "b.emergency_contact," : ""}
          u.name AS seeker_name,
          u.email AS seeker_email,
          cp.name AS careprovider_name,
          cp.hourly_rate,
          cp.address
        FROM bookings b
        JOIN users u ON b.seeker_id = u.user_id
        ${
          meta.hasResourceId
            ? "JOIN careproviders cp ON b.resource_id = cp.id"
            : "LEFT JOIN careproviders cp ON cp.created_by = b.provider_id"
        }
        WHERE ${
          meta.hasResourceId
            ? "cp.created_by = ?"
            : "b.provider_id = ?"
        }
        ORDER BY ${dateExpr} DESC
      `;
      params = [req.user.userId];
    } else {
      // provider_id references careproviders.id; filter via cp.created_by
      sql = `
        SELECT
          b.id,
          b.status,
          b.provider_id,
          ${dateExpr} AS booking_date,
          ${meta.hasStartDate ? "b.start_date," : ""}
          ${meta.hasEndDate ? "b.end_date," : ""}
          b.total_amount,
          b.special_instructions,
          b.service_address,
          ${meta.hasEmergencyContact ? "b.emergency_contact," : ""}
          u.name AS seeker_name,
          u.email AS seeker_email,
          cp.name AS careprovider_name,
          cp.specialization,
          cp.hourly_rate,
          cp.address
        FROM bookings b
        JOIN users u ON b.seeker_id = u.user_id
        JOIN careproviders cp ON b.provider_id = cp.id
        WHERE cp.created_by = ?
        ORDER BY ${dateExpr} DESC
      `;
      params = [req.user.userId];
    }

    console.log("Fetching provider bookings with SQL:", sql);
    console.log("Provider user ID:", params[0]);
    const [rows] = await connection.query(sql, params);
    console.log("Provider bookings found:", rows.length);

    res.json(rows);
  } catch (err) {
    console.error("❌ Get provider bookings error:", err.message);
    res.status(500).json({
      error: "Failed to fetch bookings",
      details: err.message,
    });
  } finally {
    // Release the connection back to the pool
    if (connection) {
      connection.release();
    }
  }
}

// ================================
// Confirm booking (Provider only)
// ================================
export async function confirmBooking(req, res) {
  try {
    const meta = await getBookingSchemaMeta();

    let sql = "";
    let params = [];

    if (meta.providerIdIsUser) {
      // Direct update if provider_id is user_id
      if (meta.hasResourceId) {
        sql = `
          UPDATE bookings b
          JOIN careproviders cp ON b.resource_id = cp.id
          SET b.status = 'confirmed'
          WHERE b.id = ? AND cp.created_by = ? AND b.status = 'pending'
        `;
      } else {
        sql = "UPDATE bookings SET status = 'confirmed' WHERE id = ? AND provider_id = ? AND status = 'pending'";
      }
      params = [req.params.id, req.user.userId];
    } else {
      // Update via join if provider_id is careprovider_id
      sql = `
        UPDATE bookings b
        JOIN careproviders cp ON b.provider_id = cp.id
        SET b.status = 'confirmed'
        WHERE b.id = ? AND cp.created_by = ? AND b.status = 'pending'
      `;
      params = [req.params.id, req.user.userId];
    }

    console.log("Confirming booking with SQL:", sql);
    const [result] = await pool.query(sql, params);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        error: "Booking not found, not owned by you, or already confirmed",
      });
    }

    res.json({ message: "Booking confirmed successfully" });
  } catch (err) {
    console.error("❌ Confirm booking error:", err.message);
    res.status(500).json({
      error: "Failed to confirm booking",
      details: err.message,
    });
  }
}

// ================================
// Cancel booking (Seeker only)
// ================================
export async function cancelBooking(req, res) {
  try {
    const [result] = await pool.query(
      "UPDATE bookings SET status = 'cancelled' WHERE id = ? AND seeker_id = ? AND status IN ('pending', 'confirmed')",
      [req.params.id, req.user.userId],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        error: "Booking not found, not owned by you, or cannot be cancelled",
      });
    }

    res.json({ message: "Booking cancelled successfully" });
  } catch (err) {
    console.error("❌ Cancel booking error:", err.message);
    res.status(500).json({
      error: "Failed to cancel booking",
      details: err.message,
    });
  }
}

// ================================
// Complete booking (Provider only)
// ================================
export async function completeBooking(req, res) {
  try {
    const meta = await getBookingSchemaMeta();

    let sql = "";
    let params = [];

    if (meta.providerIdIsUser) {
      // Direct update if provider_id is user_id
      sql =
        "UPDATE bookings SET status = 'completed' WHERE id = ? AND provider_id = ? AND status = 'confirmed'";
      params = [req.params.id, req.user.userId];
    } else {
      // Update via join if provider_id is careprovider_id
      sql = `
        UPDATE bookings b
        JOIN careproviders cp ON b.provider_id = cp.id
        SET b.status = 'completed'
        WHERE b.id = ? AND cp.created_by = ? AND b.status = 'confirmed'
      `;
      params = [req.params.id, req.user.userId];
    }

    console.log("Completing booking with SQL:", sql);
    const [result] = await pool.query(sql, params);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        error:
          "Booking not found, not owned by you, or not in confirmed status",
      });
    }

    res.json({ message: "Booking marked as completed" });
  } catch (err) {
    console.error("❌ Complete booking error:", err.message);
    res.status(500).json({
      error: "Failed to complete booking",
      details: err.message,
    });
  }
}

// ================================
// Get booking details (for both seeker and provider)
// ================================
export async function getBookingDetails(req, res) {
  try {
    const meta = await getBookingSchemaMeta();
    const dateExpr = meta.hasBookingDate
      ? "b.booking_date"
      : meta.hasStartDate
        ? "b.start_date"
        : "b.created_at";

    // Build comprehensive query to get booking details
    const sql = `
      SELECT
        b.id,
        b.status,
        b.start_date,
        b.end_date,
        ${dateExpr} AS booking_date,
        b.total_amount,
        b.special_instructions,
        b.service_address,
        ${meta.hasEmergencyContact ? "b.emergency_contact," : ""}
        b.created_at,
        cp.name AS careprovider_name,
        cp.specialization,
        cp.hourly_rate,
        cp.address AS careprovider_address,
        cp.phone AS careprovider_phone,
        seeker.name AS seeker_name,
        seeker.email AS seeker_email,
        seeker.phone AS seeker_phone,
        provider.name AS provider_name,
        provider.email AS provider_email
      FROM bookings b
      JOIN careproviders cp ON b.provider_id = cp.id
      JOIN users seeker ON b.seeker_id = seeker.user_id
      JOIN users provider ON cp.created_by = provider.user_id
      WHERE b.id = ?
        AND (b.seeker_id = ? OR cp.created_by = ?)
    `;

    const [rows] = await pool.query(sql, [
      req.params.id,
      req.user.userId,
      req.user.userId,
    ]);

    if (rows.length === 0) {
      return res.status(404).json({
        error: "Booking not found or you don't have access to it",
      });
    }

    const booking = rows[0];
    
    // Calculate duration and cost if not already set
    if (booking.start_date && booking.end_date) {
      const startTime = new Date(booking.start_date);
      const endTime = new Date(booking.end_date);
      const durationHours = (endTime - startTime) / (1000 * 60 * 60);
      
      booking.duration = durationHours;
      
      // Calculate total if not set
      if (!booking.total_amount && booking.hourly_rate) {
        booking.total_amount = (durationHours * booking.hourly_rate).toFixed(2);
      }
    }
    
    // Use service_address if available, otherwise fall back to careprovider address
    if (!booking.service_address && booking.careprovider_address) {
      booking.service_address = booking.careprovider_address;
    }

    res.json(booking);
  } catch (err) {
    console.error("❌ Get booking details error:", err.message);
    res.status(500).json({
      error: "Failed to fetch booking details",
      details: err.message,
    });
  }
}

// ================================
// Get all bookings (Admin only)
// ================================
export async function getAllBookings(req, res) {
  let connection = null;
  try {
    connection = await pool.getConnection();
    const meta = await getBookingSchemaMeta();

    const dateExpr = meta.hasBookingDate
      ? "b.booking_date"
      : meta.hasStartDate
        ? "b.start_date"
        : "b.created_at";

    // Always use provider_id to join with careproviders (our schema)
    const joinCareprovider = "JOIN careproviders cp ON b.provider_id = cp.id";
    const joinProviderUser = "JOIN users pu ON cp.created_by = pu.user_id";

    const sql = `
      SELECT
        b.id,
        b.status,
        ${dateExpr} AS booking_date,
        ${meta.hasStartDate ? "b.start_date," : ""}
        ${meta.hasEndDate ? "b.end_date," : ""}
        b.total_amount,
        b.special_instructions,
        b.service_address,
        su.name AS seeker_name,
        su.email AS seeker_email,
        pu.name AS provider_name,
        pu.email AS provider_email,
        cp.name AS careprovider_name,
        cp.specialization,
        cp.category
      FROM bookings b
      JOIN users su ON b.seeker_id = su.user_id
      ${joinCareprovider}
      ${joinProviderUser}
      ORDER BY ${dateExpr} DESC
    `;

    console.log("Fetching all bookings (admin) with SQL:", sql);
    const [rows] = await connection.query(sql);
    console.log("✅ Admin bookings count:", rows.length);

    res.json(rows);
  } catch (err) {
    console.error("❌ Get all bookings error:", err.message);
    res.status(500).json({
      error: "Failed to fetch bookings",
      details: err.message,
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}
