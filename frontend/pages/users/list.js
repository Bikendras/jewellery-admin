import { useEffect, useState } from "react";
import Link from "next/link";
import {
  message,
  Table,
  Button,
  Tag,
  Tooltip,
  Dropdown,
  Menu,
  Modal,
} from "antd";
import {
  AppstoreAddOutlined,
  EditOutlined,
  DeleteOutlined,
  MoreOutlined,
  StopOutlined,
  CheckCircleOutlined,
  UserOutlined,
  CrownOutlined,
} from "@ant-design/icons";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL } from "../../config/config";
import { useIntl } from "react-intl";
import Date from "../../app/components/Date";

const UserManagementList = () => {
  const intl = useIntl();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user } = useSelector(({ login }) => login);
  const role = user?.role || {};
  const isAdmin =
    user &&
    user.isCustomer === false &&
    user.isStaff === false &&
    user.isManager === false;
  const normalizeId = (v) => String(v ?? "").trim();
  const currentUserId = normalizeId(user?.id || user?._id);
  const canManage = Boolean(
    isAdmin ||
      role.superadmin ||
      role.staffview ||
      role["staff/list"] ||
      role["staff/id"] ||
      role["staff/add"] ||
      role.staffdelete,
  );
  const canEdit = Boolean(isAdmin || role.superadmin || role["staff/id"]);
  const canAdd = Boolean(isAdmin || role.superadmin || role["staff/add"]);
  const canDelete = Boolean(isAdmin || role.superadmin || role.staffdelete);
  const canToggle = Boolean(canEdit || canDelete);

  const columns = [
    {
      title: "Name",
      key: "name",
      width: 200,
      render: (_, record) => (
        <span className="link">
          {[record.name, record.surname].filter(Boolean).join(" ") || "—"}
        </span>
      ),
    },
    {
      title: "Role",
      key: "role",
      width: 120,
      render: (_, record) => {
        if (record.isManager) {
          return (
            <Tag
              icon={<CrownOutlined />}
              color="purple"
              style={{ margin: 0 }}
            >
              Manager
            </Tag>
          );
        }
        if (record.isStaff) {
          return (
            <Tag icon={<UserOutlined />} color="blue" style={{ margin: 0 }}>
              Staff
            </Tag>
          );
        }
        return <Tag color="default">—</Tag>;
      },
    },
    {
      title: "Email",
      dataIndex: "username",
      key: "username",
      width: 260,
    },
    {
      title: "Phone",
      key: "phone",
      width: 160,
      render: (_, record) => {
        const prefix = record?.prefix ? `+${record.prefix}` : "";
        const phone = record?.phone ?? "";
        const val = `${prefix}${prefix && phone ? " " : ""}${phone}`.trim();
        return <span>{val || "—"}</span>;
      },
    },
    {
      title: "Status",
      key: "isActive",
      width: 100,
      render: (_, record) =>
        record.isActive !== false ? (
          <Tag color="success">Active</Tag>
        ) : (
          <Tag color="error">Blocked</Tag>
        ),
    },
    {
      title: "Created On",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 160,
      render: (text) => <Date data={text} />,
    },
    {
      title: intl.messages["app.pages.common.action"] || "Action",
      key: "action",
      width: 72,
      align: "center",
      render: (_, record) => {
        const isSelf = currentUserId && currentUserId === normalizeId(record._id);
        const menu = (
          <Menu
            onClick={({ key, domEvent }) => {
              domEvent?.stopPropagation?.();
              if (key === "edit") {
                window.location.href = `/users/${record._id}?from=users`;
              } else if (key === "toggle") {
                Modal.confirm({
                  title:
                    record.isActive !== false
                      ? "Are you sure you want to block this user?"
                      : "Are you sure you want to unblock this user?",
                  okText: "Yes",
                  cancelText: "Cancel",
                  onOk: () => toggleActive(record._id, record.isActive !== false),
                });
              } else if (key === "delete") {
                Modal.confirm({
                  title: intl.messages["app.pages.common.youSure"] || "Are you sure?",
                  okText: intl.messages["app.pages.common.delete"] || "Delete",
                  okType: "danger",
                  cancelText: intl.messages["app.pages.common.cancel"] || "Cancel",
                  onOk: () => deleteUser(record._id),
                });
              }
            }}
          >
            {canEdit && !isSelf ? (
              <Menu.Item key="edit" icon={<EditOutlined />}>
                {intl.messages["app.pages.common.edit"] || "Edit"}
              </Menu.Item>
            ) : null}
            {canToggle && !isSelf ? (
              <Menu.Item
                key="toggle"
                icon={
                  record.isActive !== false ? (
                    <StopOutlined style={{ color: "#faad14" }} />
                  ) : (
                    <CheckCircleOutlined style={{ color: "#52c41a" }} />
                  )
                }
              >
                {record.isActive !== false ? "Block" : "Unblock"}
              </Menu.Item>
            ) : null}
            {canDelete && !isSelf ? (
              <Menu.Item key="delete" danger icon={<DeleteOutlined />}>
                {intl.messages["app.pages.common.delete"] || "Delete"}
              </Menu.Item>
            ) : null}
          </Menu>
        );

        return (
          <Dropdown overlay={menu} trigger={["click"]} placement="bottomRight">
            <Button
              type="text"
              icon={<MoreOutlined style={{ fontSize: 18 }} />}
              onClick={(e) => e.stopPropagation()}
            />
          </Dropdown>
        );
      },
    },
  ];

  const fetchUsers = () => {
    setLoading(true);
    axios
      .get(API_URL + "/users/list")
      .then((res) => {
        const rows = Array.isArray(res.data) ? res.data : [];
        const withoutSelf = currentUserId
          ? rows.filter((row) => normalizeId(row._id) !== currentUserId)
          : rows;
        setData(withoutSelf);
      })
      .catch((err) => {
        console.log(err);
        setData([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!canManage) return;
    fetchUsers();
  }, [currentUserId, canManage]);

  const toggleActive = (id, currentlyActive) => {
    return axios
      .post(`${API_URL}/users/active/${id}`, { isActive: !currentlyActive })
      .then((res) => {
        if (res?.data?.variant === "error") {
          message.error(res.data.messagge || "Update failed");
          return;
        }
        message.success(
          currentlyActive ? "User blocked successfully" : "User unblocked successfully"
        );
        fetchUsers();
      })
      .catch(() => message.error("Update failed"));
  };

  const deleteUser = (id) => {
    return axios
      .delete(`${API_URL}/users/${id}`)
      .then((res) => {
        if (res?.data?.variant === "error") {
          message.error(res.data.messagge || "Delete failed");
          return;
        }
        message.success("User deleted successfully");
        fetchUsers();
      })
      .catch(() => message.error("Delete failed"));
  };

  if (!canManage) {
    return (
      <div style={{ padding: 32, textAlign: "center", color: "#999" }}>
        You are not authorized to view this page.
      </div>
    );
  }

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 16,
        }}
      >
        <h5 style={{ margin: 0 }}>User Management</h5>
        {canAdd && (
          <Link href="/users/add">
            <Button type="primary" icon={<AppstoreAddOutlined />}>
              Add New User
            </Button>
          </Link>
        )}
      </div>
      <Table
        columns={columns}
        dataSource={data}
        rowKey="_id"
        pagination={{ position: "bottom", defaultPageSize: 50 }}
        loading={
          loading
            ? {
                spinning: true,
                tip: intl.formatMessage({
                  id: "app.pages.common.loadingList",
                  defaultMessage: "Loading…",
                }),
              }
            : false
        }
        locale={{ emptyText: "No users found" }}
      />
    </div>
  );
};

export default UserManagementList;
