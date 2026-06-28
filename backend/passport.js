import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Strategy as JwtStrategy } from "passport-jwt";
import { Strategy as AnonymousStrategy } from "passport-anonymous";
import Users from "./models/users.model.js";
import Customer from "./models/customer.model.js";
import {
  ACCOUNT_BLOCKED_MESSAGE,
  isCustomerAllowedPortalAccess,
} from "./utils/customerPortalAccess.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

const jwtSecret = process.env.PASPORTJS_KEY;
if (!jwtSecret) {
  throw new Error(
    "Missing PASPORTJS_KEY in backend .env. Set PASPORTJS_KEY to a non-empty secret and restart the server."
  );
}

const webCookieExtractor = (req) => {
  let token = null;

  if (req.headers && req?.headers?.authorization) {
    token = req?.headers?.authorization
  } else
    if (req && req.cookies) {
      token = req.cookies["access_token_user"];
    }
  return token;
};

const adminCookieExtractor = (req) => {
  let token = null;
  // Support both cookie-based auth and Authorization header (some clients send JWT there)
  if (req?.headers?.authorization) {
    token = req.headers.authorization;
  } else if (req?.cookies) {
    token = req.cookies["access_token_admin"];
  }
  return token;
};

// Admin JWT Authorization
passport.use(
  "admin-jwt",
  new JwtStrategy(
    {
      jwtFromRequest: adminCookieExtractor,
      secretOrKey: jwtSecret,
    },
    (payload, done) => {
      Users.findById({ _id: payload.sub }, (err, user) => {
        if (err) return done(err, false);
        if (!user || user.isActive === false) return done(null, false);
        return done(null, user);
      });
    }
  )
);

// User JWT Authorization
passport.use(
  "user-jwt",
  new JwtStrategy(
    {
      jwtFromRequest: webCookieExtractor,
      secretOrKey: jwtSecret,
    },
    (payload, done) => {
      Customer.findById({ _id: payload.sub }, async (err, user) => {
        if (err) return done(err, false);
        if (!user || user.isActive === false) return done(null, false);
        try {
          const allowed = await isCustomerAllowedPortalAccess(user);
          if (!allowed) return done(null, false);
          return done(null, user);
        } catch (e) {
          return done(e, false);
        }
      });
    }
  )
);

passport.use(
  "admin-local",
  new LocalStrategy((username, password, done) => {
       Users.findOne({ username }, (err, user) => {
      if (err) return done(err);
      if (!user) return done(null, false);
      if (user.isActive === false) {
        return done(null, false, { message: ACCOUNT_BLOCKED_MESSAGE });
      }
      user.comparePassword(password, done);
    });
  })
);

// Helper function to validate email format
const isValidEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

// User Authentication password local strategy using email and password
passport.use('user-local',
  new LocalStrategy({
    usernameField: 'email',
    passwordField: 'password' // this is the virtual field on the model
  }, (email, password, done) => {
    // Check if email format is valid
    if (email.includes('@') && !isValidEmail(email)) {
      return done(null, false, { message: "Email format is incorrect" });
    }

    Customer.findOne(
      { $or: [{ email }, { origPhoneInput: email }] },
      (err, user) => {
        if (err) return done(err);
        if (!user) return done(null, false);
        if ( !user.isActive && !user.emailVerified) {
          return done(null, false, { message: 'Your Email has not been verified.'});
        } else if( !user.isActive && user.emailVerified ){
          return done(null, false, { message: 'Your account has been blocked.' });
        }
        isCustomerAllowedPortalAccess(user)
          .then((allowed) => {
            if (!allowed) {
              return done(null, false, { message: 'Your account has been blocked.' });
            }
            user.comparePassword(password, done);
          })
          .catch((e) => done(e));
      }
    );
  })
);

passport.use(new AnonymousStrategy());
