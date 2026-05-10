const express = require("express");
const Photo = require("../db/photoModel");
const User = require("../db/userModel");
const mongoose = require("mongoose");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");

// ==========================================
// [GET] Lấy danh sách ảnh của một User
// ==========================================
router.get("/photosOfUser/:id", async (request, response) => {
  const id = request.params.id;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return response.status(400).send("ID người dùng không hợp lệ.");
  }

  try {
    // 1. Lấy danh sách ảnh của user
    const photos = await Photo.find({ user_id: id })
      .select("_id user_id file_name date_time comments")
      .lean();

    if (!photos) {
      return response.status(400).send("Không tìm thấy ảnh.");
    }

    // 2. Lắp ráp dữ liệu (Assembling) và Truy vấn đồng thời (Concurrent)
    const processedPhotos = await Promise.all(
      photos.map(async (photo) => {
        const processedComments = await Promise.all(
          photo.comments.map(async (comment) => {
            // Lấy thông tin user của người đã comment
            const commentUser = await User.findById(comment.user_id)
              .select("_id first_name last_name")
              .lean();

            return {
              _id: comment._id,
              comment: comment.comment,
              date_time: comment.date_time,
              user: commentUser, // Chèn object user thay vì user_id
            };
          })
        );

        return {
          _id: photo._id,
          user_id: photo.user_id,
          file_name: photo.file_name,
          date_time: photo.date_time,
          comments: processedComments,
        };
      })
    );

    response.status(200).json(processedPhotos);
  } catch (error) {
    response
      .status(500)
      .json({ message: "Lỗi hệ thống", error: error.message });
  }
});

// ==========================================
// [POST] Thêm bình luận mới vào ảnh (PROBLEM 2)
// ==========================================
router.post("/commentsOfPhoto/:photo_id", async (request, response) => {
  const photoId = request.params.photo_id;
  const { comment } = request.body;
  const userId = request.session.userId; // Lấy ID người dùng từ Session

  // YÊU CẦU ĐỀ BÀI: Kiểm tra bình luận rỗng và trả về 400 Bad Request
  if (!comment || comment.trim().length === 0) {
    return response.status(400).send("Bình luận không được để trống.");
  }

  // Kiểm tra ID ảnh có đúng định dạng MongoDB không
  if (!mongoose.Types.ObjectId.isValid(photoId)) {
    return response.status(400).send("ID ảnh không hợp lệ.");
  }

  try {
    // 1. Tìm bức ảnh trong Database
    const photo = await Photo.findById(photoId);
    if (!photo) {
      return response.status(404).send("Không tìm thấy ảnh.");
    }

    // 2. Tạo object bình luận mới theo cấu trúc Schema
    const newComment = {
      comment: comment,
      user_id: userId,
      date_time: new Date(), // Lưu thời gian hiện tại
    };

    // 3. Đẩy bình luận mới vào mảng comments của bức ảnh
    photo.comments.push(newComment);

    // 4. Lưu lại sự thay đổi vào Database
    await photo.save();

    response.status(200).send("Thêm bình luận thành công.");
  } catch (error) {
    console.error("Lỗi khi thêm bình luận:", error);
    response.status(500).send("Lỗi server khi thêm bình luận.");
  }
});

// ==========================================
// [POST] Upload ảnh mới (PROBLEM 3)
// ==========================================

// 1. Đảm bảo thư mục images tồn tại
const imageDir = path.join(__dirname, "../images");
if (!fs.existsSync(imageDir)) {
  fs.mkdirSync(imageDir);
}

// 2. Cấu hình Multer để tạo tên file duy nhất và nơi lưu trữ
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, imageDir); // Nơi lưu file: thư mục images
  },
  filename: function (req, file, cb) {
    // Tạo tên file độc nhất bằng thời gian thực + số ngẫu nhiên
    const uniqueName =
      Date.now() +
      "-" +
      Math.round(Math.random() * 1e9) +
      path.extname(file.originalname);
    cb(null, uniqueName);
  },
});
const upload = multer({ storage: storage });

// 3. Khai báo API Upload
// upload.single("photo") sẽ tự động hứng file từ FormData có tên là "photo"
router.post("/new", upload.single("photo"), async (req, res) => {
  const userId = req.session.userId;

  // Yêu cầu đề bài: Reject 400 nếu không có file
  if (!req.file) {
    return res.status(400).send("Không có file nào được tải lên.");
  }

  try {
    // Tạo đối tượng Photo mới
    const newPhoto = new Photo({
      file_name: req.file.filename, // Tên file duy nhất vừa tạo
      date_time: new Date(), // Thời gian tạo
      user_id: userId, // ID của người đang đăng nhập
      comments: [],
    });

    // Lưu vào database
    await newPhoto.save();

    res.status(200).send("Tải ảnh lên thành công");
  } catch (error) {
    console.error("Lỗi upload ảnh:", error);
    res.status(500).send("Lỗi server khi lưu ảnh.");
  }
});

module.exports = router;
