import pool from "../config/db.js";

// ✅ Get profile (works for both seeker & provider)
export async function getProfile(req, res) {
  try {
    // First get the user's role to determine which additional data to fetch
    const [userRows] = await pool.query(
      `SELECT user_id, name, email, role, created_at AS member_since, address, phone, emergency_contact
       FROM users WHERE user_id = ?`,
      [req.user.userId]
    );

    if (userRows.length === 0) return res.status(404).json({ error: "Profile not found" });
    
    const profile = userRows[0];
    
    // Based on role, fetch additional profile data
    if (profile.role === 'provider') {
      // Fetch provider-specific data
      const [providerRows] = await pool.query(
        `SELECT address, description AS bio, category AS specialties,
                experience_years, available_at AS availability,
                verification_doc_url AS certificates, phone,
                is_verified, image, id
         FROM careproviders WHERE created_by = ?`,
        [req.user.userId]
      );
      
      if (providerRows.length > 0) {
        Object.assign(profile, providerRows[0]);
        
        // Calculate completed jobs
        const [completedJobs] = await pool.query(
          `SELECT COUNT(*) as count FROM bookings 
           WHERE provider_id = ? AND status = 'completed'`,
          [providerRows[0].id]
        );
        profile.completedJobs = completedJobs[0].count;
        
        // Calculate response rate (confirmed bookings / total bookings)
        const [totalBookings] = await pool.query(
          `SELECT COUNT(*) as count FROM bookings WHERE provider_id = ?`,
          [providerRows[0].id]
        );
        const [confirmedBookings] = await pool.query(
          `SELECT COUNT(*) as count FROM bookings 
           WHERE provider_id = ? AND status IN ('confirmed', 'completed')`,
          [providerRows[0].id]
        );
        
        if (totalBookings[0].count > 0) {
          profile.responseRate = Math.round((confirmedBookings[0].count / totalBookings[0].count) * 100);
        } else {
          profile.responseRate = 100;
        }
      }
      
      // Convert specialties string → array (if stored as comma-separated)
      if (profile.specialties) {
        profile.specialties = profile.specialties.split(",").map(s => s.trim());
      }

      // Convert certificates string → array (future: could use separate table)
      if (profile.certificates) {
        profile.certificates = profile.certificates.split(",").map(c => c.trim());
      }
    } else if (profile.role === 'seeker') {
      // For seekers, use users table fields and normalize emergency_contact
      profile.address = profile.address || "";
      profile.phone = profile.phone || "";
      if (profile.emergency_contact) {
        profile.emergencyContact = profile.emergency_contact;
        delete profile.emergency_contact;
      } else {
        profile.emergencyContact = profile.emergencyContact || "";
      }
    }

    console.log("✅ Profile data retrieved:", profile);
    res.json(profile);
  } catch (err) {
    console.error("❌ Get profile error:", err.message);
    res.status(500).json({ error: "Failed to fetch profile" });
  }
}

// ✅ Update profile (role-based)
export async function updateProfile(req, res) {
  try {
    const { name, email, address, phone, emergencyContact, bio, specialties, experience_years, availability, certificates, image } = req.body;

    if (req.user.role === "seeker") {
      // For seekers, update users table including address, phone, emergency_contact
      await pool.query(
        "UPDATE users SET name = ?, email = ?, address = ?, phone = ?, emergency_contact = ? WHERE user_id = ?",
        [name, email, address || null, phone || null, emergencyContact || null, req.user.userId]
      );
    } else if (req.user.role === "provider") {
      // Update basic user fields
      await pool.query(
        "UPDATE users SET name = ?, email = ? WHERE user_id = ?",
        [name, email, req.user.userId]
      );

      // Update provider-specific details in careproviders
      await pool.query(
        `UPDATE careproviders 
         SET address = ?, description = ?, category = ?, experience_years = ?, available_at = ?, verification_doc_url = ?, image = ?
         WHERE created_by = ?`,
        [
          address,
          bio,
          Array.isArray(specialties) ? specialties.join(",") : specialties,
          experience_years,
          availability,
          Array.isArray(certificates) ? certificates.join(",") : certificates,
          image || null,
          req.user.userId
        ]
      );
    }

    res.json({ message: "Profile updated successfully" });
  } catch (err) {
    console.error("❌ Update profile error:", err.message);
    res.status(500).json({ error: "Failed to update profile" });
  }
}
