const express = require("express");
const Photo = require("../db/photoModel");
const User = require("../db/userModel");
const mongoose = require("mongoose");
const router = express.Router();

// [GET] /api/photo/photosOfUser/:id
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
    // Chúng ta dùng Promise.all để fetch thông tin user của các comment nhanh nhất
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

module.exports = router;
