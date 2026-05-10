const express = require("express");
const User = require("../db/userModel");
const Photo = require("../db/photoModel"); // PHẢI IMPORT THÊM PHOTO MODEL
const mongoose = require("mongoose");
const router = express.Router();

// 1. [GET] /api/user/list - Cập nhật thêm việc đếm số ảnh và số bình luận
router.get("/list", async (request, response) => {
  try {
    const users = await User.find({}).select("_id first_name last_name").lean();

    // Dùng Promise.all để đếm dữ liệu cho từng user đồng thời
    const usersWithCounts = await Promise.all(
      users.map(async (user) => {
        // Đếm số ảnh user đã đăng
        const photoCount = await Photo.countDocuments({ user_id: user._id });

        // Đếm số bình luận user đã viết (tìm các bức ảnh chứa comment của user này)
        const photosWithUserComments = await Photo.find({
          "comments.user_id": user._id,
        })
          .select("comments")
          .lean();

        let commentCount = 0;
        photosWithUserComments.forEach((photo) => {
          // Lọc ra đúng những comment do user này viết trong bức ảnh đó
          const userComments = photo.comments.filter(
            (c) => c.user_id.toString() === user._id.toString()
          );
          commentCount += userComments.length;
        });

        return { ...user, photoCount, commentCount };
      })
    );

    response.status(200).json(usersWithCounts);
  } catch (error) {
    response.status(500).json({ message: "Lỗi Server", error: error.message });
  }
});

// 2. [GET] /api/user/:id - Giữ nguyên như cũ
router.get("/:id", async (request, response) => {
  const id = request.params.id;
  if (!mongoose.Types.ObjectId.isValid(id))
    return response.status(400).send("ID không hợp lệ.");
  try {
    const user = await User.findById(id)
      .select("_id first_name last_name location description occupation")
      .lean();
    if (!user) return response.status(400).send("Không tìm thấy người dùng.");
    response.status(200).json(user);
  } catch (error) {
    response.status(500).json({ message: "Lỗi Server", error: error.message });
  }
});

// 3. API MỚI (EXTRA CREDIT): [GET] /api/user/comments/:id - Lấy tất cả bình luận của 1 user
router.get("/comments/:id", async (request, response) => {
  const id = request.params.id;
  if (!mongoose.Types.ObjectId.isValid(id))
    return response.status(400).send("ID không hợp lệ.");

  try {
    // Tìm tất cả ảnh có chứa bình luận của user này
    const photos = await Photo.find({ "comments.user_id": id })
      .select("_id file_name user_id comments")
      .lean();

    let allUserComments = [];

    // Bóc tách dữ liệu: Chỉ lấy đúng comment của user này, gán thêm thông tin ảnh
    photos.forEach((photo) => {
      photo.comments.forEach((comment) => {
        if (comment.user_id.toString() === id.toString()) {
          allUserComments.push({
            _id: comment._id,
            comment: comment.comment,
            date_time: comment.date_time,
            photo_id: photo._id, // ID ảnh để link tới
            photo_file_name: photo.file_name, // Tên file để làm Thumbnail
            photo_owner_id: photo.user_id, // Người sở hữu ảnh
          });
        }
      });
    });

    // Sắp xếp bình luận mới nhất lên đầu
    allUserComments.sort(
      (a, b) => new Date(b.date_time) - new Date(a.date_time)
    );

    response.status(200).json(allUserComments);
  } catch (error) {
    response.status(500).json({ message: "Lỗi Server", error: error.message });
  }
});
// ==========================================
// [POST] Đăng ký người dùng mới (PROBLEM 4)
// ==========================================
router.post("/", async (req, res) => {
  const {
    login_name,
    password,
    first_name,
    last_name,
    location,
    description,
    occupation,
  } = req.body;

  // 1. Kiểm tra các trường bắt buộc không được để trống
  if (!login_name || login_name.trim() === "")
    return res.status(400).send("Tên đăng nhập không được để trống.");
  if (!password || password.trim() === "")
    return res.status(400).send("Mật khẩu không được để trống.");
  if (!first_name || first_name.trim() === "")
    return res.status(400).send("Tên (First Name) không được để trống.");
  if (!last_name || last_name.trim() === "")
    return res.status(400).send("Họ (Last Name) không được để trống.");

  try {
    // 2. Kiểm tra login_name đã tồn tại chưa
    const existingUser = await User.findOne({ login_name: login_name });
    if (existingUser) {
      return res
        .status(400)
        .send("Tên đăng nhập này đã được sử dụng. Vui lòng chọn tên khác.");
    }

    // 3. Tạo User mới
    const newUser = new User({
      login_name,
      password,
      first_name,
      last_name,
      location: location || "",
      description: description || "",
      occupation: occupation || "",
    });

    await newUser.save();

    // 4. Trả về thông tin (yêu cầu bắt buộc phải có login_name)
    res.status(200).json({
      login_name: newUser.login_name,
      _id: newUser._id,
    });
  } catch (error) {
    console.error("Lỗi đăng ký:", error);
    res.status(500).send("Lỗi server khi đăng ký tài khoản.");
  }
});

module.exports = router;
