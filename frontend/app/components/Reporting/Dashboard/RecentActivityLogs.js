import React, { useEffect, useState } from "react";
import { Table, Tag } from "antd";
import { API_URL } from "../../../../config/config";
import axios from "axios";
import Date from "../../Date";
import Link from "next/link";
import { useIntl } from "react-intl";

const roleColor = {
  Admin: "purple",
  Manager: "blue",
  Staff: "green",
};

const DEFAULT_PAGE_SIZE = 50;

const Page = ({
  dateFilter = null,
  viewAll = false,
  fullPage = false,
  previewLimit = null,
}) => {
  const intl = useIntl();
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(
    previewLimit != null ? previewLimit : DEFAULT_PAGE_SIZE
  );
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);

  const useServerPagination = previewLimit == null;

  const columns = [
    {
      title: "Date",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 200,
      render: (text) => <Date data={text} showTime />,
    },
    {
      title: "User",
      dataIndex: "userName",
      key: "userName",
      width: 300,
      render: (_text, record) => (
        <div className="gx-contact-list-info" style={{ paddingLeft: 0 }}>
          <div className="gx-contact-name">{record?.userName || "—"}</div>
          {record?.userEmail ? (
            <div className="gx-email">({record.userEmail})</div>
          ) : null}
        </div>
      ),
    },
    {
      title: "Role",
      dataIndex: "userRole",
      key: "userRole",
      width: 140,
      render: (role) => (
        <Tag color={roleColor[role] || "default"}>{role || "—"}</Tag>
      ),
    },
    {
      title: "Activity",
      dataIndex: "description",
      key: "description",
    },
  ];

  const getDataFc = () => {
    setLoading(true);
    const body = { date: dateFilter };

    if (useServerPagination) {
      body.page = page;
      body.pageSize = pageSize;
    } else {
      body.limit = previewLimit;
      body.page = 1;
      body.pageSize = previewLimit;
    }

    axios
      .post(API_URL + "/reporting/activityLogs", body)
      .then((response) => {
        if (response?.data?.success) {
          setLogs(response.data.result || []);
          setTotal(
            typeof response.data.total === "number"
              ? response.data.total
              : (response.data.result || []).length
          );
        } else {
          setLogs([]);
          setTotal(0);
        }
      })
      .catch((err) => {
        console.log(err);
        setLogs([]);
        setTotal(0);
      })
      .finally(() => {
        setLoading(false);
        setInitialized(true);
      });
  };

  useEffect(() => {
    setPage(1);
  }, [dateFilter, previewLimit]);

  useEffect(() => {
    getDataFc();
  }, [dateFilter, page, pageSize, previewLimit]);

  if (!initialized && loading) {
    return <></>;
  }

  const tableTitle = (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 8,
      }}
    >
      <span>
        {useServerPagination
          ? `Showing: ${logs.length} activities (Total: ${total})`
          : "Activity Logs"}
      </span>
      {viewAll && !fullPage && (
        <Link href="/activityLogs">
          <a>View All</a>
        </Link>
      )}
    </div>
  );

  return (
    <div
      style={{
        marginTop: fullPage ? 0 : 20,
        marginBottom: fullPage ? 0 : 20,
      }}
    >
      <Table
        className={fullPage ? "table-responsive" : undefined}
        title={() => tableTitle}
        columns={columns}
        dataSource={logs}
        rowKey="_id"
        loading={
          loading
            ? {
                spinning: true,
                tip:
                  intl.formatMessage({
                    id: "app.pages.common.loadingList",
                    defaultMessage: "Loading…",
                  }),
              }
            : false
        }
        pagination={
          useServerPagination
            ? {
                position: "bottom",
                current: page,
                pageSize,
                total,
                showSizeChanger: true,
                pageSizeOptions: ["10", "20", "50", "100"],
                onChange: (nextPage, nextPageSize) => {
                  setPage(nextPage);
                  setPageSize(nextPageSize);
                },
              }
            : false
        }
        locale={{ emptyText: "No activity recorded for this period" }}
      />
    </div>
  );
};

export default Page;
