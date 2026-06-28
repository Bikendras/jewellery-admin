import express from "express";
import passport from "passport";
import "../passport.js";
import UserController from "../controllers/users.js";
import AdminUsersController from "../controllers/adminUsers.js";
import ProductController from "../controllers/products.js";
const router = express.Router();

const wrongCredsUser = "Incorrect email or password.";
const wrongCredsAdmin = "Incorrect username or password.";

router.post("/loginuser", (req, res, next) => {
  passport.authenticate("user-local", { session: false }, (err, user, info) => {
    if (err) return next(err);
    if (!user) {
      return res.status(401).json({
        isAuthenticated: false,
        message: info?.message || wrongCredsUser,
        error: true,
      });
    }
    req.user = user;
    return UserController.loginuser(req, res);
  })(req, res, next);
});

router.post("/login", (req, res, next) => {
  passport.authenticate("admin-local", { session: false }, (err, user, info) => {
    if (err) return next(err);
    if (!user) {
      return res.status(401).json({
        isAuthenticated: false,
        messagge: info?.message || wrongCredsAdmin,
      });
    }
    req.user = user;
    return UserController.login(req, res);
  })(req, res, next);
});


router.put("/updatePasswordViaEmail", UserController.updatePasswordViaEmail);

router.post("/googleLogin", UserController.googleLogin); 

router.post("/register", UserController.register);
router.post("/sendOtp", UserController.sendOtp);
router.post("/verifyOtp", UserController.verifyOtp);
router.post("/verifyEmail", UserController.verifyEmail);

router.get("/reset", UserController.reset);

router.post("/forgotPassword", UserController.forgotPassword);

router.post("/forgotpasswordcustomer", UserController.forgotpasswordcustomer);
router.get("/verifyCustomerResetToken", UserController.verifyCustomerResetToken);
router.put("/resetPasswordCustomer", UserController.resetPasswordCustomer);

router.get(
  "/logout",
  passport.authenticate("admin-jwt", { session: false }),
  UserController.logout
);

router.get(
  "/logoutUser",
  passport.authenticate("user-jwt", { session: false }),
  UserController.logoutUser
);

router.post(
  "/deleteUser",
  passport.authenticate("user-jwt", { session: false }),
  UserController.deleteUserAccount
);

router.get(
  "/admin",
  passport.authenticate("admin-jwt", { session: false }),
  UserController.admin
);

router.get(
  "/authenticateduser",
  passport.authenticate("user-jwt", { session: false }),
  UserController.authenticateduser
);

router.get(
  "/authenticated",
  passport.authenticate("admin-jwt", { session: false }),
  UserController.authenticated
);

router.post(
  "/admindashboard",
  passport.authenticate("admin-jwt", { session: false }),
  ProductController.getAdminDashboardData
);

// ── Admin user management (staff / managers from users collection) ──────────
// All named routes above must be declared before /:id to avoid conflicts.

router
  .route("/list")
  .get(
    passport.authenticate("admin-jwt", { session: false }),
    AdminUsersController.getAll
  );

router
  .route("/counts")
  .get(
    passport.authenticate("admin-jwt", { session: false }),
    AdminUsersController.counts
  );

router
  .route("/add")
  .post(
    passport.authenticate("admin-jwt", { session: false }),
    AdminUsersController.add
  );

router
  .route("/active/:id")
  .post(
    passport.authenticate("admin-jwt", { session: false }),
    AdminUsersController.updateActive
  );

router
  .route("/:id")
  .get(
    passport.authenticate("admin-jwt", { session: false }),
    AdminUsersController.getById
  );

router
  .route("/:id")
  .delete(
    passport.authenticate("admin-jwt", { session: false }),
    AdminUsersController.deleteById
  );

router
  .route("/:id")
  .post(
    passport.authenticate("admin-jwt", { session: false }),
    AdminUsersController.update
  );

export default router;
