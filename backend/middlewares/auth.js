import passport from "passport";
import "../passport.js";

const exports = {};

exports.jwtAuth = async (req, res, next) =>{
	passport.authenticate("local", { session: false })
}


export default exports;
