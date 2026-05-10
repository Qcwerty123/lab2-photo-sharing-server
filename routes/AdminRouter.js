const express = require("express");
const User = require("../db/userModel");
const router = express.Router();

// [POST] /api/admin/login
router.post("/login", async (req, res) => {
  const { login_name, password } = req.body; // Bổ sung lấy password

  try {
    const user = await User.findOne({ login_name: login_name }).lean();

    if (!user) {
      return res.status(400).send("Tên đăng nhập không tồn tại."); // Trả về 400 thay vì 401 cho logic form
    }

    // KIỂM TRA MẬT KHẨU (PROBLEM 4)
    if (user.password !== password) {
      return res.status(400).send("Mật khẩu không chính xác.");
    }

    // Lưu session
    req.session.userId = user._id;
    req.session.firstName = user.first_name;

    res.status(200).json({
      _id: user._id,
      first_name: user.first_name,
      last_name: user.last_name,
    });
  } catch (error) {
    res.status(500).send("Lỗi server.");
  }
});

// [POST] /api/admin/logout
router.post("/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).send("Không thể đăng xuất.");
    }
    res.clearCookie("connect.sid");
    res.status(200).send("Đăng xuất thành công.");
  });
});

module.exports = router;
