import React from "react";
import {Avatar, Popover} from "antd";
import { useDispatch, useSelector } from "react-redux";
import {
  logout_r
} from "../../../redux/actions";
import Link from "next/link";
import router from "next/router";
import AuthService from "../../../util/services/authservice";
import { IMG_URL } from "../../../config/config";

const avatarSrc = (path) => {
  if (!path) return "/images/avatar.jpg";
  if (typeof path === "string" && path.startsWith("http")) return path;
  return IMG_URL + path;
};

const UserProfile = ({ compact = false }) => {
  const dispatch = useDispatch();
  const { user } = useSelector(({ login }) => login);
  const userMenuOptions = (
    <ul className="gx-user-popover">
      <li><Link href={"/staff/" + user.id}>My Account</Link></li>
      <li  onClick={async () => {
                await dispatch(logout_r());
                let t = "";
                try {
                  t = localStorage.getItem("admin_fcm_token") || "";
                  localStorage.removeItem("admin_fcm_token");
                } catch {}
                AuthService.logout(t);
                router.push("/signin");
              }}>
        Logout
      </li>
    </ul>
  );

  return (
    <div className={`gx-flex-row gx-align-items-center ${compact ? "" : "gx-mb-4"} gx-avatar-row`}>
      <Popover placement="bottomRight" content={userMenuOptions} trigger="click">
        <Avatar
          key={user.image || "avatar"}
          src={avatarSrc(user.image)}
          className={`gx-size-40 gx-pointer ${compact ? "" : "gx-mr-3"}`}
          alt=""
        />
        {!compact ? (
          <span className="gx-avatar-name">{user.name}<i className="icon icon-chevron-down gx-fs-xxs gx-ml-2"/></span>
        ) : null}
      </Popover>
    </div>
  )
};

export default UserProfile;
