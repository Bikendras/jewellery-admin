import React, { useEffect, useState } from "react";

import { Layout, Menu, Dropdown, Button, Select, Popover, Badge } from "antd";
import { useDispatch, useSelector } from "react-redux";
import {
  logout_r,
  changeCollapsed_r,
  switchLanguage,
} from "../../../redux/actions";

import AuthService from "../../../util/services/authservice";
import { languageData, API_URL } from "../../../config/config";
import axios from "axios";
import router from "next/router";
import AppNotification from "../../components/AppNotification";
import UserProfile from "../Sidebar/UserProfile";
import { initAdminForegroundMessaging } from "../../../util/firebase";
import { handleFcmPayloadForRealtime } from "../../../util/adminRealtimeEvents";
const { Header } = Layout;
import {TAB_SIZE} from "../../../constants/ThemeSetting";
const Sidebar = () => {
  const dispatch = useDispatch();
  const [size, setSize] = useState([0, 0]);
  const { isAuthenticated } = useSelector(({ login }) => login);
  const { collapsed, width } = useSelector(({ settings }) => settings);
  const [notifyUnread, setNotifyUnread] = useState(0);
  const [notifyRefreshKey, setNotifyRefreshKey] = useState(0);

  useEffect(() => {
    if (size[0] > 770) {
      dispatch(changeCollapsed_r(false));
    }

    function updateSize() {
      setSize([window.innerWidth, window.innerHeight]);
    }
    window.addEventListener("resize", updateSize);
    updateSize();
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  useEffect(() => {
    axios
      .get(`${API_URL}/notifications/me-admin?limit=30`)
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : [];
        setNotifyUnread(list.filter((r) => !r.isRead).length);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let cancelled = false;
    let unsubscribe = () => {};
    void initAdminForegroundMessaging((payload) => {
      handleFcmPayloadForRealtime(payload);

      axios
        .get(`${API_URL}/notifications/me-admin?limit=30`)
        .then((res) => {
          const list = Array.isArray(res.data) ? res.data : [];
          setNotifyUnread(list.filter((r) => !r.isRead).length);
          setNotifyRefreshKey((k) => k + 1);
        })
        .catch(() => {});

      try {
        const title =
          payload?.notification?.title ||
          payload?.data?.title ||
          "New notification";
        const body =
          payload?.notification?.body ||
          payload?.data?.message ||
          payload?.data?.body ||
          "";
        if (
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          // eslint-disable-next-line no-new
          new Notification(title, {
            body,
            icon: "/images/logo.png",
            tag: payload?.data?.notificationId
              ? `notif-${payload.data.notificationId}`
              : undefined,
          });
        }
      } catch (e) {
        console.log("admin foreground notify display failed:", e?.message || e);
      }
    }).then((off) => {
      if (cancelled) {
        if (typeof off === "function") off();
        return;
      }
      unsubscribe = typeof off === "function" ? off : () => {};
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isAuthenticated]);

  return (
    <Header>
        {/* <div className="gx-linebar gx-mr-3">
            <i className="gx-icon-btn icon icon-menu"
            onClick={() => dispatch(changeCollapsed_r(!collapsed))}
            />
        </div> */}
        <ul className="gx-header-notifications gx-ml-auto">
            <li className="gx-notify">
              <Popover
                overlayClassName="gx-popover-horizantal"
                placement="bottomRight"
                content={<AppNotification onUnreadChange={setNotifyUnread} refreshKey={notifyRefreshKey} />}
                trigger="click"
                           >
                <Badge count={notifyUnread} overflowCount={99} size="small" offset={[12, -4]}>
                  <span className="gx-pointer gx-d-inline-block" style={{ lineHeight: 1 }}>
                    <i className="icon icon-notification" style={{ fontSize: "26px" }} />
                  </span>
                </Badge>
              </Popover>
            </li>
            <li className="gx-user-nav gx-d-flex gx-align-items-center">
              <UserProfile compact />
            </li>
            {width >= TAB_SIZE ? null :
            <>
                <li className="gx-user-nav">{/* <UserInfo/> */}</li>
            </>
            }
        </ul>    
    </Header>
  );
};

export default Sidebar;
