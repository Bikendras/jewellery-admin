import { useEffect, useState } from "react";
import Router from "next/router";
import {
  message,
  Table,
  Tooltip,
  Button,
  Drawer,
  Tag,
  Dropdown,
  Menu,
  Modal,
} from "antd";
import {
  DeleteOutlined,
  MoreOutlined,
  StopOutlined,
  CheckCircleOutlined,
} from "@ant-design/icons";
import axios from "axios";
import moment from "moment";
import { useSelector } from "react-redux";
import { API_URL } from "../../config/config";
import { useIntl } from "react-intl";
import IntlMessages from "../../util/IntlMessages";
import Price from "../../app/components/Price";

const Default = ({ getData = [] }) => {
  const intl = useIntl();
  const [data, seTdata] = useState(getData);
  const [orderDrawerOpen, setOrderDrawerOpen] = useState(false);
  const [orderHistoryLoading, setOrderHistoryLoading] = useState(false);
  const [orderHistoryRows, setOrderHistoryRows] = useState([]);
  const [orderDrawerTitle, setOrderDrawerTitle] = useState("");
  const [orderDrawerRecord, setOrderDrawerRecord] = useState(null);
  const { user } = useSelector(({ login }) => login);
  const { role } = user;

  const openCustomerOrders = (record) => {
    const name = `${record.name || ""}`.trim() || "Customer";
    setOrderDrawerTitle(name);
    setOrderDrawerRecord(record);
    setOrderDrawerOpen(true);
    setOrderHistoryLoading(true);
    setOrderHistoryRows([]);
    axios
      .get(`${API_URL}/orders/customer-profile/${record._id}`)
      .then((res) => {
        const d = res.data;
        if (d?.variant === "error") {
          message.error(d.messagge || "Failed to load orders");
          setOrderHistoryRows([]);
          return;
        }
        setOrderHistoryRows(Array.isArray(d) ? d : []);
      })
      .catch(() => {
        message.error("Failed to load orders");
        setOrderHistoryRows([]);
      })
      .finally(() => setOrderHistoryLoading(false));
  };

  const orderHistoryColumns = [
    {
      title: intl.messages["app.pages.customers.orderDate"] || "Order date",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 150,
      render: (v) =>
        v ? (
          <Tooltip placement="top" title={moment(v).fromNow()}>
            {moment(v).format("DD-MMM-YY HH:mm")}
          </Tooltip>
        ) : (
          "—"
        ),
    },
    {
      title: intl.messages["app.pages.customers.itemName"] || "Item name",
      dataIndex: "itemName",
      key: "itemName",
      ellipsis: true,
      render: (text) => (
        <Tooltip title={text}>
          <span>{text}</span>
        </Tooltip>
      ),
    },
    {
      title:
        intl.messages["app.pages.customers.paymentAmount"] || "Payment amount",
      dataIndex: "payableAmount",
      key: "payableAmount",
      width: 140,
      render: (v) => <Price data={v} />,
    },
    {
      title: intl.messages["app.pages.common.status"] || "Status",
      dataIndex: "status",
      key: "status",
      width: 130,
    },
  ];

  const columns = [
    {
      title: intl.messages["app.pages.customers.name"] || "Name",
      dataIndex: "name",
      key: "name",
      width: 200,
      render: (text, record) => (
        <span className="link">{record.name}</span>
      ),
    },
    {
      title: intl.messages["app.pages.customers.vip"] || "VIP",
      key: "is_VIP",
      width: 80,
      render: (_, record) =>
        record.is_VIP ? (
          <Tag
            color="gold"
            style={{ margin: 0, fontSize: 12, lineHeight: "18px", padding: "0 6px" }}
          >
            {intl.messages["app.pages.customers.vipTag"] || "VIP"}
          </Tag>
        ) : (
          <span style={{ color: "#bfbfbf" }}>—</span>
        ),
    },
    {
      title:
        intl.messages["app.pages.customers.repeatCustomer"] || "Repeat customer",
      key: "isRepeatCustomer",
      width: 130,
      render: (_, record) =>
        record.isRepeatCustomer ? (
          <Tag
            color="blue"
            style={{ margin: 0, fontSize: 12, lineHeight: "18px", padding: "0 6px" }}
          >
            {intl.messages["app.pages.customers.repeatCustomerTag"] || "Repeated"}
          </Tag>
        ) : (
          <span style={{ color: "#bfbfbf" }}>—</span>
        ),
    },
    {
      title: intl.messages["app.pages.common.email"],
      dataIndex: "email",
      key: "email",
      width: 280,
    },
    {
      title: "Phone",
      key: "phone",
      width: 180,
      render: (_, record) => {
        const prefix = record?.prefix ? `+${record.prefix}` : "";
        const phone = record?.phone ?? "";
        const value = `${prefix}${prefix && phone ? " " : ""}${phone}`.trim();
        return <span className="link">{value || "-"}</span>;
      },
    },
    {
      title:
        intl.messages["app.pages.customers.totalSpending"] || "Total spending",
      key: "totalSpending",
      width: 140,
      render: (_, record) =>
        record.totalSpending != null ? (
          <Price data={record.totalSpending} />
        ) : (
          <span style={{ color: "#bfbfbf" }}>—</span>
        ),
    },
    {
      title: intl.messages["app.pages.customers.orders"] || "Orders",
      key: "orders",
      width: 110,
      render: (_, record) => {
        if (!role["orders/list"] && !role["customers/id"]) {
          return <span style={{ color: "#bfbfbf" }}>—</span>;
        }
        return (
          <Button
            type="default"
            size="small"
            onClick={() => openCustomerOrders(record)}
          >
            {intl.messages["app.pages.customers.viewOrders"] || "Orders"}
          </Button>
        );
      },
    },
    {
      title: intl.messages["app.pages.common.action"],
      key: "_id",
      width: 72,
      align: "center",
      render: (_, record) => {
        const canDelete = Boolean(
          role["customersdelete"] || role["customers/delete"]
        );
        const canToggle = Boolean(role["customers/id"] || canDelete);
        if (!canToggle && !canDelete) {
          return <span style={{ color: "#bfbfbf" }}>—</span>;
        }
        const blockLabel =
          record.isActive !== false
            ? intl.messages["app.pages.customers.blockUser"] || "Block customer"
            : intl.messages["app.pages.customers.unblockUser"] ||
              "Unblock customer";

        const menu = (
          <Menu
            onClick={({ key, domEvent }) => {
              domEvent?.stopPropagation?.();
              if (key === "toggle") {
                Modal.confirm({
                  title:
                    record.isActive !== false
                      ? intl.messages["app.pages.customers.blockConfirm"] ||
                        "Are you sure you want to block?"
                      : intl.messages["app.pages.customers.unblockConfirm"] ||
                        "Are you sure you want to unblock?",
                  okText: intl.messages["app.pages.common.ok"] || "OK",
                  cancelText:
                    intl.messages["app.pages.common.cancel"] || "Cancel",
                  onOk: () => toggleActive(record._id, record.isActive !== false),
                });
              } else if (key === "delete") {
                Modal.confirm({
                  title: intl.messages["app.pages.common.youSure"],
                  okText: intl.messages["app.pages.common.delete"] || "Delete",
                  okType: "danger",
                  cancelText:
                    intl.messages["app.pages.common.cancel"] || "Cancel",
                  onOk: () => deleteCustomer(record._id),
                });
              }
            }}
          >
            {canToggle ? (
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
                {blockLabel}
              </Menu.Item>
            ) : null}
            {canDelete ? (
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
              aria-label={intl.messages["app.pages.common.action"] || "Actions"}
              icon={<MoreOutlined style={{ fontSize: 18 }} />}
              onClick={(e) => e.stopPropagation()}
            />
          </Dropdown>
        );
      },
    },
  ];

  const getDataFc = () => {
    axios
      .get(API_URL + "/customers")
      .then((response) => {
        seTdata(Array.isArray(response.data) ? response.data : []);
      })
      .catch((err) => console.log(err));
  };

  useEffect(() => {
    getDataFc();
  }, []);

  const toggleActive = (id, currentlyActive) => {
    return axios
      .post(`${API_URL}/customers/active/${id}`, { isActive: !currentlyActive })
      .then((res) => {
        if (res?.data?.variant === "error") {
          message.error(res?.data?.messagge || "Update failed");
          return Promise.reject(new Error(res?.data?.messagge || "Update failed"));
        }
        message.success(
          currentlyActive
            ? intl.messages["app.pages.customers.blockOk"] ||
              "Customer access restricted"
            : intl.messages["app.pages.customers.unblockOk"] ||
              "Customer access restored"
        );
        getDataFc();
      })
      .catch((err) => {
        const msg =
          err?.response?.data?.messagge ||
          err?.message ||
          "Update failed";
        message.error(msg);
        return Promise.reject(err);
      });
  };

  const deleteCustomer = (id) => {
    return axios
      .delete(`${API_URL}/customers/${id}`)
      .then((res) => {
        if (res?.data?.variant === "error") {
          message.error(res?.data?.messagge || "Delete failed");
          return Promise.reject(new Error(res?.data?.messagge || "Delete failed"));
        }
        message.success(intl.messages["app.pages.common.deleted"] || "Deleted");
        getDataFc();
      })
      .catch((err) => {
        message.error("Delete failed");
        return Promise.reject(err);
      });
  };

  return (
    <div>
      <Table
        title={() => intl.messages["app.pages.customers.list"]}
        columns={columns}
        pagination={{ position: "bottom", defaultPageSize: 50 }}
        dataSource={data}
        rowKey={(r) => r.listKey || String(r._id)}
      />
      <Drawer
        title={
          (intl.messages["app.pages.customers.orderHistory"] || "Order history") +
          (orderDrawerTitle ? ` — ${orderDrawerTitle}` : "")
        }
        placement="right"
        width={720}
        onClose={() => {
          setOrderDrawerOpen(false);
          setOrderDrawerRecord(null);
        }}
        visible={orderDrawerOpen}
        destroyOnClose
      >
        {orderDrawerRecord && orderDrawerRecord.totalSpending != null && (
          <div style={{ marginBottom: 16 }}>
            <strong>
              {intl.messages["app.pages.customers.totalSpending"] ||
                "Total spending"}
              {": "}
            </strong>
            <Price data={orderDrawerRecord.totalSpending} />
          </div>
        )}
        <Table
          size="small"
          loading={orderHistoryLoading}
          columns={orderHistoryColumns}
          dataSource={orderHistoryRows}
          rowKey="_id"
          pagination={{ pageSize: 20, showSizeChanger: false }}
          scroll={{ x: 600 }}
        />
      </Drawer>
    </div>
  );
};

Default.getInitialProps = async ({ req }) => {
  if (!req?.headers?.cookie) {
    return {};
  } else {
    const res = await axios.get(API_URL + "/customers", {
      headers: req ? { cookie: req.headers.cookie } : undefined,
    });
    return { getData: Array.isArray(res.data) ? res.data : [] };
  }
};

export default Default;
