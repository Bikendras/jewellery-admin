import { useEffect, useState } from "react";
import Link from "next/link";
import Router from "next/router";
import { Space, message, Table, Popconfirm, Button } from "antd";
import { EditOutlined, DeleteOutlined, AppstoreAddOutlined } from "@ant-design/icons";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL, IMG_URL } from "../../../config/config";
import { useIntl } from "react-intl";
import IntlMessages from "../../../util/IntlMessages";
import Date from "../../../app/components/Date";

const Default = () => {
  const intl = useIntl();
  const [data, seTdata] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user } = useSelector(({ login }) => login);
  const role = user?.role ?? {};
  const isAdminUser = Boolean(
    user &&
      user.isCustomer === false &&
      user.isStaff === false &&
      user.isManager === false,
  );
  const resolveImageSrc = (value) =>
    value ? (/^https?:\/\//i.test(value) ? value : IMG_URL + value) : "";

  const columns = [
    {
      title: intl.messages["app.pages.common.name"],
      dataIndex: "name",
      key: "name",
      render: (text) => <span className="link">{text}</span>,
    },
    {
      title: "Rate type",
      dataIndex: "valueType",
      key: "valueType",
      render: (t) => (t === "fixed" ? "Fixed (₹)" : "Percent (%)"),
    },
    {
      title: "Default value",
      dataIndex: "defaultValue",
      key: "defaultValue",
      render: (v, row) =>
        row.valueType === "fixed" ? `₹ ${v}` : `${v}%`,
    },
    {
      title: intl.messages["app.pages.common.image"],
      dataIndex: "image",
      key: "image",
      render: (text, record) =>
        record.image ? (
          <img src={resolveImageSrc(record.image)} height={48} width={64} alt="" />
        ) : (
          "—"
        ),
    },
    {
      title: "Created On",
      dataIndex: "createdAt",
      key: "createdAt",
      render: (text) => <Date data={text} />,
    },
    {
      title: intl.messages["app.pages.common.action"],
      key: "action",
      width: 200,
      render: (text, record) => (
        <span className="link ant-dropdown-link">
          {role["masters/id"] ? (
            <Link href={"/masters/taxTypes/" + record._id}>
              <a>
                <EditOutlined style={{ fontSize: "150%", marginLeft: "15px", color: "#1890ff" }} />
              </a>
            </Link>
          ) : null}
          {role["mastersdelete"] ? (
            <Popconfirm placement="left" title="Sure to delete?" onConfirm={() => deleteData(record._id)}>
              <a>
                <DeleteOutlined style={{ fontSize: "150%", marginLeft: "15px", color: "red" }} />
              </a>
            </Popconfirm>
          ) : null}
        </span>
      ),
    },
  ];

  const getData = () => {
    setLoading(true);
    axios
      .get(API_URL + "/masters/taxTypes")
      .then((res) => {
        seTdata(res.data || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    getData();
  }, []);

  const deleteData = (id) => {
    axios.delete(`${API_URL}/masters/taxTypes/${id}`).then(() => {
      message.success("Tax type deleted");
      getData();
    });
  };

  return (
    <div>
      {isAdminUser ? (
        <div className="link ant-dropdown-link">
          <Link href="/masters/taxTypes/add">
            <a>
              <Button type="primary" icon={<AppstoreAddOutlined />}>
                Add Tax Type
              </Button>
            </a>
          </Link>
        </div>
      ) : null}
      <Table
        className="table"
        loading={loading}
        columns={columns}
        dataSource={data}
        rowKey="_id"
        pagination={{ pageSize: 20 }}
      />
    </div>
  );
};

export default Default;
