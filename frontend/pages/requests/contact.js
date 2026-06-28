import { useEffect, useState } from "react";

import { Table } from "antd";

import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL } from "../../config/config";

import { useIntl } from "react-intl";
import Date from "../../app/components/Date";

const COMMENT_PREVIEW_LENGTH = 120;

function CommentCell({ text }) {
  const [expanded, setExpanded] = useState(false);
  const value = typeof text === "string" ? text.trim() : "";

  if (!value) {
    return <span className="text-muted">—</span>;
  }

  const isLong = value.length > COMMENT_PREVIEW_LENGTH;
  const preview = isLong ? `${value.slice(0, COMMENT_PREVIEW_LENGTH)}…` : value;

  return (
    <div style={{ maxWidth: 320, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
      <span>{expanded || !isLong ? value : preview}</span>
      {isLong && (
        <button
          type="button"
          className="link"
          style={{
            marginLeft: 6,
            padding: 0,
            border: "none",
            background: "none",
            color: "#038fde",
            cursor: "pointer",
            font: "inherit",
          }}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? "less" : "see"}
        </button>
      )}
    </div>
  );
}

const Default = () => {
  const intl = useIntl();

  const [data, seTdata] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user } = useSelector(({ login }) => login);
  const { role } = user;

  const columns = [
    {
      title: intl.messages["app.pages.common.name"],
      dataIndex: "name",
      key: "name",
      width: 150,
      render: (text) => <span className="link">{text}</span>,
    },
    {
        title: "Email",
        dataIndex: "email",
        key: "email",
        width: 150,
        render: (text) => <span className="link">{text}</span>,
    },
    {
        title: "Phone Number",
        dataIndex: "phone",
        key: "phone",
        width: 150,
        render: (text, record) => <span className="link">{`${text}`}</span>,
    },
    {
        title: "Type",
        dataIndex: "type",
        key: "type",
        width: 150,
        render: (text) => <span className="link">{text}</span>,
    },
    {
      title: "Comment",
      dataIndex: "comments",
      key: "comments",
      width: 340,
      render: (text) => <CommentCell text={text} />,
    },
    {
      title: "Created On",
      dataIndex: "createdAt",
      key: "createdAt",
      render: (text) => <Date data={text} />,
    },
   
  ];

  const getData = () => {
    setLoading(true);
    axios
      .get(API_URL + "/customers/getContactRequest")
      .then((response) => {
        const rows =
          response.data?.success && Array.isArray(response.data.result)
            ? response.data.result
            : [];
        seTdata(rows);
      })
      .catch((err) => {
        console.log(err);
        seTdata([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    getData();
  }, []);

  return (
    <div>
      <Table
        className="table-responsive"
        title={() => "Contact Requests"}
        columns={columns}
        pagination={{ position: "bottom",  defaultPageSize: 50}}
        dataSource={data}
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
    </div>
  );
};

export default Default;
