const express = require("express");
const app = express();
const cors = require("cors");
const session = require("express-session");
const dbConnect = require("./db/dbConnect");
const path = require("path");

// IMPORT CÁC ROUTER
const AdminRouter = require("./routes/AdminRouter"); // Thêm dòng này
const UserRouter = require("./routes/UserRouter");
const PhotoRouter = require("./routes/PhotoRouter");
// ...

dbConnect();

app.set("trust proxy", 1);

const corsOptions = { origin: true, credentials: true };
app.use(cors(corsOptions));
app.use(express.json());

app.use("/images", express.static(path.join(__dirname, "images")));

app.use(
  session({
    secret: "secret-key-photo-app",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      maxAge: 60 * 30 * 1000,
      secure: true,
      sameSite: "none",
    },
  })
);

// 1. ĐỂ ADMIN ROUTER Ở ĐÂY (Vùng mở cửa tự do)
app.use("/api/admin", AdminRouter);

// 2. GÁC CỔNG Ở ĐÂY
app.use((req, res, next) => {
  if (req.session.userId) {
    next();
  } else {
    res.status(401).send("Unauthorized: Vui lòng đăng nhập.");
  }
});

// 3. ĐỂ CÁC ROUTER BẢO MẬT Ở DƯỚI CÙNG
app.use("/api/user", UserRouter);
app.use("/api/photo", PhotoRouter);

app.listen(8080, () => {
  console.log("server listening on port 8080");
});
