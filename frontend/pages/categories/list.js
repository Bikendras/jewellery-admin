import { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import Router from "next/router";
import {
  message,
  Table,
  Popconfirm,
  Button,
  Input,
  Tabs,
  Tag,
  Tooltip,
} from "antd";
import {
  EditOutlined,
  DeleteOutlined,
  AppstoreAddOutlined,
  SearchOutlined,
  UndoOutlined,
  RestOutlined,
} from "@ant-design/icons";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL } from "../../config/config";
import func from "../../util/helpers/func";
import { useIntl } from "react-intl";
import IntlMessages from "../../util/IntlMessages";
import Date from "../../app/components/Date";

const { TabPane } = Tabs;

const Default = ({ getData = [] }) => {
  const intl = useIntl();
  const [data, seTdata] = useState(getData);
  const [deletedData, setDeletedData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deletedLoading, setDeletedLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("active");
  const debounceRef = useRef(null);
  const cancelTokenRef = useRef(null);
  const { user } = useSelector(({ login }) => login);
  const isAdmin =
    user &&
    user.isCustomer === false &&
    user.isStaff === false &&
    user.isManager === false;
  const role = user?.role ?? {};
  const canAddCategories = Boolean(
    isAdmin || role.superadmin || role["categories/add"],
  );
  const canEditCategories = Boolean(
    isAdmin || role.superadmin || role["categories/id"],
  );
  const canDeleteCategories = Boolean(
    isAdmin || role.superadmin || role.categoriesdelete,
  );

  // ── Active list ──────────────────────────────────────────────────────────
  const activeColumns = [
    {
      title: intl.messages["app.pages.common.order"],
      dataIndex: "order",
      key: "order",
      render: (text) => <span className="link">{text}</span>,
    },
    {
      title: intl.messages["app.pages.common.title"],
      dataIndex: "title",
      key: "title",
      render: (text) => <span className="link">{text}</span>,
    },
    {
      title: intl.messages["app.pages.common.description"],
      dataIndex: "description",
      key: "description",
    },
    {
      title: "Created On",
      dataIndex: "createdAt",
      key: "createdAt",
      render: (text) => <Date data={text} />,
    },
    {
      title: intl.messages["app.pages.common.action"],
      key: "_id",
      width: 160,
      render: (_, record) => {
        if (!canEditCategories && !canDeleteCategories) return null;
        return (
          <span className="link ant-dropdown-link">
            {canEditCategories && (
              <Tooltip title="Edit">
                <Link href={"/categories/" + record._id}>
                  <a>
                    <EditOutlined
                      style={{ fontSize: "150%", marginLeft: "15px", color: "#1890ff" }}
                    />
                  </a>
                </Link>
              </Tooltip>
            )}
            {canDeleteCategories && !record.children && (
              <Tooltip title="Move to Trash">
                <Popconfirm
                  placement="left"
                  title="Move this category to trash?"
                  okText="Yes, trash it"
                  cancelText="Cancel"
                  onConfirm={() => softDelete(record._id)}
                >
                  <a style={{ marginLeft: 15 }}>
                    <DeleteOutlined style={{ fontSize: "150%", color: "red" }} />
                  </a>
                </Popconfirm>
              </Tooltip>
            )}
          </span>
        );
      },
    },
  ];

  // ── Trash list ────────────────────────────────────────────────────────────
  const trashColumns = [
    {
      title: intl.messages["app.pages.common.order"],
      dataIndex: "order",
      key: "order",
    },
    {
      title: intl.messages["app.pages.common.title"],
      dataIndex: "title",
      key: "title",
      render: (text) => <span style={{ color: "#999" }}>{text}</span>,
    },
    {
      title: intl.messages["app.pages.common.description"],
      dataIndex: "description",
      key: "description",
    },
    {
      title: "Deleted At",
      dataIndex: "deletedAt",
      key: "deletedAt",
      render: (text) => (text ? <Date data={text} /> : "—"),
    },
    {
      title: intl.messages["app.pages.common.action"],
      key: "_id",
      width: 200,
      render: (_, record) => {
        if (!canEditCategories && !canDeleteCategories) return null;
        return (
          <span className="link ant-dropdown-link">
            {canEditCategories && (
              <Tooltip title="Restore">
                <a style={{ marginLeft: 8 }} onClick={() => restoreCategory(record._id)}>
                  <UndoOutlined style={{ fontSize: "150%", color: "#52c41a" }} />
                </a>
              </Tooltip>
            )}
            {canEditCategories && (
              <Tooltip title="Edit while in trash">
                <Link href={"/categories/" + record._id}>
                  <a style={{ marginLeft: 15 }}>
                    <EditOutlined style={{ fontSize: "150%", color: "#1890ff" }} />
                  </a>
                </Link>
              </Tooltip>
            )}
            {canDeleteCategories && (
              <Tooltip title="Delete Permanently">
                <Popconfirm
                  placement="left"
                  title="Permanently delete? This cannot be undone."
                  okText="Delete Forever"
                  okType="danger"
                  cancelText="Cancel"
                  onConfirm={() => hardDelete(record._id)}
                >
                  <a style={{ marginLeft: 15 }}>
                    <DeleteOutlined style={{ fontSize: "150%", color: "#ff4d4f" }} />
                  </a>
                </Popconfirm>
              </Tooltip>
            )}
          </span>
        );
      },
    },
  ];

  // ── Data fetching ─────────────────────────────────────────────────────────
  const getDataFc = useCallback((q = "") => {
    if (cancelTokenRef.current) {
      cancelTokenRef.current.cancel("Superseded by newer request");
    }
    cancelTokenRef.current = axios.CancelToken.source();
    setLoading(true);

    axios
      .get(API_URL + "/categories", {
        params: q ? { q } : {},
        cancelToken: cancelTokenRef.current.token,
      })
      .then((response) => {
        const rows = Array.isArray(response.data) ? response.data : [];
        seTdata(q ? rows : rows.length > 0 ? func.getCategoriesTree(rows) : []);
        setLoading(false);
      })
      .catch((err) => {
        if (!axios.isCancel(err)) {
          console.log(err);
          seTdata([]);
          setLoading(false);
        }
      });
  }, []);

  const getDeletedFc = useCallback(() => {
    setDeletedLoading(true);
    axios
      .get(API_URL + "/categories/deleted")
      .then((response) => {
        setDeletedData(Array.isArray(response.data) ? response.data : []);
      })
      .catch((err) => {
        console.log(err);
        setDeletedData([]);
      })
      .finally(() => setDeletedLoading(false));
  }, []);

  useEffect(() => {
    getDataFc();
    return () => {
      if (cancelTokenRef.current) cancelTokenRef.current.cancel("Component unmounted");
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handleTabChange = (key) => {
    setActiveTab(key);
    if (key === "trash") {
      getDeletedFc();
    }
  };

  // ── Search ────────────────────────────────────────────────────────────────
  const handleSearch = (e) => {
    const value = e.target.value;
    setSearchQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      getDataFc(value.trim());
    }, 400);
  };

  // ── Actions ───────────────────────────────────────────────────────────────
  const softDelete = (id) => {
    axios
      .delete(`${API_URL}/categories/${id}`)
      .then(() => {
        message.success("Category moved to trash");
        getDataFc(searchQuery.trim());
      })
      .catch(() => message.error("Failed to delete category"));
  };

  const restoreCategory = (id) => {
    axios
      .post(`${API_URL}/categories/${id}/restore`)
      .then(() => {
        message.success("Category restored successfully");
        getDeletedFc();
        getDataFc();
      })
      .catch(() => message.error("Failed to restore category"));
  };

  const hardDelete = (id) => {
    axios
      .delete(`${API_URL}/categories/${id}/permanent`)
      .then(() => {
        message.success("Category permanently deleted");
        getDeletedFc();
      })
      .catch(() => message.error("Failed to permanently delete category"));
  };

  const isSearchActive = searchQuery.trim().length > 0;

  // ── Tab labels ────────────────────────────────────────────────────────────
  const trashTabLabel = (
    <span>
      <RestOutlined />
      Trash
      {deletedData.length > 0 && (
        <Tag color="red" style={{ marginLeft: 6, fontSize: 11 }}>
          {deletedData.length}
        </Tag>
      )}
    </span>
  );

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <h5 style={{ margin: 0 }}>
          <IntlMessages id="app.pages.category.list" />
        </h5>
        {canAddCategories && (
          <Link href="/categories/add">
            <Button type="primary" icon={<AppstoreAddOutlined />}>
              Add New Category
            </Button>
          </Link>
        )}
      </div>

      <Tabs activeKey={activeTab} onChange={handleTabChange}>
        <TabPane tab="Active Categories" key="active">
          <div style={{ marginBottom: 16, maxWidth: 360 }}>
            <Input
              placeholder="Search by title or description…"
              prefix={<SearchOutlined style={{ color: "#bfbfbf" }} />}
              value={searchQuery}
              onChange={handleSearch}
              allowClear
            />
          </div>
          <Table
            columns={activeColumns}
            pagination={{ position: "bottom", defaultPageSize: 50 }}
            dataSource={data}
            expandable={isSearchActive ? undefined : { defaultExpandAllRows: true }}
            rowKey="_id"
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
          />
        </TabPane>

        <TabPane tab={trashTabLabel} key="trash">
          <Table
            columns={trashColumns}
            pagination={{ position: "bottom", defaultPageSize: 50 }}
            dataSource={deletedData}
            rowKey="_id"
            loading={
              deletedLoading
                ? {
                    spinning: true,
                    tip: intl.formatMessage({
                      id: "app.pages.common.loadingList",
                      defaultMessage: "Loading…",
                    }),
                  }
                : false
            }
            locale={{ emptyText: "Trash is empty" }}
          />
        </TabPane>
      </Tabs>
    </div>
  );
};

Default.getInitialProps = async ({ req }) => {
  if (!req?.headers?.cookie) {
    return {};
  } else {
    const res = await axios.get(API_URL + "/categories", {
      headers: req ? { cookie: req.headers.cookie } : undefined,
    });
    const dataManipulate = func.getCategoriesTree(res.data);
    return { getData: dataManipulate };
  }
};

export default Default;
