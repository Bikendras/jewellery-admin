import mongoose from "mongoose";
const emailLogSchema = new mongoose.Schema({
    emailType: String,
    to: String,
    time: Date,
    viewedAt: Date
}, {
    timestamps: false
});

const emailLog = mongoose.model("emailLog", emailLogSchema);

emailLog.log = (data) => {
    return data.save((error, doc) => {
        if (error) {
            console.log(error);
        }
    })
}

export default emailLog;