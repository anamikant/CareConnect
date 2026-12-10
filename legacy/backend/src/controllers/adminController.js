import pool from "../config/db.js";

// ================================
// Get all users
// ================================
export async function listUsers(req, res) {
  try {
    const [rows] = await pool.query(
      "SELECT user_id, name, email, role, created_at, is_flagged FROM users",
    );
    res.json(rows);
  } catch (err) {
    console.error("❌ List users error:", err.message);
    res.status(500).json({ error: "Failed to fetch users" });
  }
}

// ================================
// Get all bookings
// ================================
export async function listBookings(req, res) {
  let connection = null;
  try {
    connection = await pool.getConnection();
    
    // Detect schema
    const [cols] = await connection.query("SHOW COLUMNS FROM bookings");
    const colSet = new Set(cols.map((c) => c.Field));
    const hasResourceId = colSet.has("resource_id");
    const hasBookingDate = colSet.has("booking_date");
    const hasStartDate = colSet.has("start_date");

    const dateExpr = hasBookingDate
      ? "b.booking_date"
      : hasStartDate
        ? "b.start_date"
        : "b.created_at";

    const joinCareprovider = hasResourceId
      ? "JOIN careproviders cp ON b.resource_id = cp.id"
      : "JOIN careproviders cp ON b.provider_id = cp.id";

    const sql = `
      SELECT
        b.id,
        b.status,
        ${dateExpr} AS booking_date,
        ${hasStartDate ? "b.start_date," : ""}
        b.total_amount,
        s.name AS seeker_name,
        s.email AS seeker_email,
        pu.name AS provider_name,
        pu.email AS provider_email,
        cp.name AS careprovider_name,
        cp.specialization,
        cp.category
      FROM bookings b
      JOIN users s ON b.seeker_id = s.user_id
      ${joinCareprovider}
      JOIN users pu ON cp.created_by = pu.user_id
      ORDER BY b.created_at DESC
    `;

    console.log("Admin fetching all bookings with SQL:", sql);
    const [rows] = await connection.query(sql);
    console.log("✅ Admin bookings count:", rows.length);
    
    res.json(rows);
  } catch (err) {
    console.error("❌ List bookings error:", err.message);
    res.status(500).json({ error: "Failed to fetch bookings" });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

// ================================
// Get unverified careproviders
// ================================
export async function listUnverifiedCareproviders(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.name, c.specialization, c.hourly_rate, c.experience_years,
              c.verification_doc_url, c.created_at, c.description, c.mail, c.address
       FROM careproviders c
       WHERE c.is_verified = 0
       ORDER BY c.created_at DESC`,
    );
    console.log("✅ Found unverified caregivers:", rows.length);
    res.json(rows);
  } catch (err) {
    console.error("❌ List unverified caregivers error:", err.message);
    res.status(500).json({ error: "Failed to fetch unverified caregivers" });
  }
}

// ================================
// Delete a user (optional admin action)
// ================================
export async function deleteUser(req, res) {
  let connection = null;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const userId = req.params.id;
    console.log("Attempting to delete user:", userId);

    // Get careprovider IDs for this user
    const [caregivers] = await connection.query("SELECT id FROM careproviders WHERE created_by = ?", [userId]);
    const caregiverIds = caregivers.map(c => c.id);

    // Delete bookings where user is provider (via careproviders)
    if (caregiverIds.length > 0) {
      await connection.query("DELETE FROM bookings WHERE provider_id IN (?)", [caregiverIds]);
    }
    
    // Delete bookings where user is seeker
    await connection.query("DELETE FROM bookings WHERE seeker_id = ?", [userId]);
    
    // Delete reviews for caregivers
    if (caregiverIds.length > 0) {
      await connection.query("DELETE FROM reviews WHERE resource_id IN (?)", [caregiverIds]);
    }
    
    // Delete careprovider records
    await connection.query("DELETE FROM careproviders WHERE created_by = ?", [userId]);
    
    // Delete the user
    const [result] = await connection.query("DELETE FROM users WHERE user_id = ?", [userId]);

    if (result.affectedRows === 0) {
      await connection.rollback();
      return res.status(404).json({ error: "User not found" });
    }

    await connection.commit();
    console.log("✅ User deleted successfully:", userId);
    res.json({ message: "User deleted" });
  } catch (err) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackErr) {
        console.error("Rollback error:", rollbackErr.message);
      }
    }
    console.error("❌ Delete user error:", err.message);
    console.error(err.stack);
    res.status(500).json({ error: "Failed to delete user", details: err.message });
  } finally {
    if (connection) connection.release();
  }
}

// ================================
// Get dashboard data
// ================================
export async function getDashboardData(req, res) {
  try {
    console.log("🔄 Admin dashboard: Fetching statistics...");

    // Get total users count
    const [usersResult] = await pool.query(
      "SELECT COUNT(*) as count FROM users",
    );
    const totalUsers = usersResult[0].count;

    // Get pending verifications count
    const [pendingResult] = await pool.query(
      "SELECT COUNT(*) as count FROM careproviders WHERE is_verified = 0",
    );
    const pendingVerifications = pendingResult[0].count;

    // Get total bookings count
    const [bookingsResult] = await pool.query(
      "SELECT COUNT(*) as count FROM bookings",
    );
    const totalBookings = bookingsResult[0].count;

    // Get active providers count
    const [providersResult] = await pool.query(
      "SELECT COUNT(*) as count FROM users WHERE role = 'provider'",
    );
    const activeProviders = providersResult[0].count;

    // Get flagged accounts count (for demo purposes, using 0)
    const flaggedAccounts = 0;

    // Get recent activity (last 5 registrations)
    const [recentActivity] = await pool.query(`
      SELECT u.name, u.role, u.created_at, 'registration' as type
      FROM users u
      ORDER BY u.created_at DESC
      LIMIT 5
    `);

    // Format recent activity
    const formattedActivity = recentActivity.map((activity, index) => ({
      id: index + 1,
      message: `New ${activity.role} ${activity.name} registered`,
      timestamp: activity.created_at,
      type: activity.type,
    }));

    // Get pending actions
    const pendingActions = [];
    if (pendingVerifications > 0) {
      pendingActions.push({
        id: 1,
        count: pendingVerifications,
        label: "pending verifications",
        type: "verification",
      });
    }

    console.log("✅ Admin dashboard stats compiled successfully");

    res.json({
      stats: {
        totalUsers,
        pendingVerifications,
        totalBookings,
        activeProviders,
        flaggedAccounts,
      },
      recentActivity: formattedActivity,
      pendingActions,
    });
  } catch (err) {
    console.error("❌ Dashboard data error:", err.message);
    res.status(500).json({ error: "Failed to fetch dashboard data" });
  }
}

// ================================
// Flag/Unflag a user
// ================================
export async function flagUser(req, res) {
  try {
    const userId = req.params.id;
    const { flagged } = req.body;

    // Update user's flagged status
    const [result] = await pool.query(
      "UPDATE users SET is_flagged = ? WHERE user_id = ?",
      [flagged ? 1 : 0, userId],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    res.json({
      message: `User ${flagged ? "flagged" : "unflagged"} successfully`,
    });
  } catch (err) {
    console.error("❌ Flag user error:", err.message);
    res.status(500).json({ error: "Failed to update user flag status" });
  }
}

// ================================
// Get reports data
// ================================
export async function getReports(req, res) {
  try {
    // Get booking statistics
    const [bookingStats] = await pool.query(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending
      FROM bookings
    `);

    // Get user statistics
    const [userStats] = await pool.query(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN role = 'careseeker' THEN 1 ELSE 0 END) as seekers,
        SUM(CASE WHEN role = 'careprovider' THEN 1 ELSE 0 END) as providers,
        SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) as admins
      FROM users
    `);

    // Get recent bookings for timeline
    const [recentBookings] = await pool.query(`
      SELECT b.id, b.status, b.booking_date, b.created_at,
             s.name AS seeker_name,
             p.name AS provider_name
      FROM bookings b
      JOIN users s ON b.seeker_id = s.user_id
      JOIN users p ON b.provider_id = p.user_id
      ORDER BY b.created_at DESC
      LIMIT 10
    `);

    res.json({
      bookingStats: bookingStats[0],
      userStats: userStats[0],
      recentBookings,
    });
  } catch (err) {
    console.error("❌ Reports data error:", err.message);
    res.status(500).json({ error: "Failed to fetch reports data" });
  }
}

// ================================
// Get all caregivers
// ================================
export async function listAllCaregivers(req, res) {
  try {
    const [rows] = await pool.query(`
      SELECT c.id, c.name, c.specialization, c.hourly_rate, c.is_verified, c.created_at,
             c.experience_years, c.address, c.phone, c.mail, c.category,
             u.email, u.user_id, u.name as provider_name
      FROM careproviders c
      JOIN users u ON c.created_by = u.user_id
      ORDER BY c.created_at DESC
    `);
    console.log("✅ Found caregivers:", rows.length);
    res.json(rows);
  } catch (err) {
    console.error("❌ List all caregivers error:", err.message);
    res.status(500).json({ error: "Failed to fetch caregivers" });
  }
}
