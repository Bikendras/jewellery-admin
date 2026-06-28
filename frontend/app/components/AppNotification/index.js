import { useCallback, useEffect, useState } from "react";
import { List, Badge, Typography, Button } from "antd";
import axios from "axios";
import moment from "moment";
import { API_URL } from "../../../config/config";

const { Text } = Typography;

export default function AppNotification({ onUnreadChange, refreshKey = 0 }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchRows = useCallback(() => {
    setLoading(true);
    axios
      .get(`${API_URL}/notifications/me-admin?limit=30`)
      .then((res) => setRows(Array.isArray(res.data) ? res.data : []))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  useEffect(() => {
    if (refreshKey > 0) fetchRows();
  }, [refreshKey, fetchRows]);

  const unread = rows.filter((r) => !r.isRead).length;

  useEffect(() => {
    onUnreadChange?.(unread);
  }, [unread, onUnreadChange]);

  return (
    <div style={{ width: 360, maxWidth: "80vw" }}>
      <div style={{ marginBottom: 8 }}>
        <Text strong>Notifications</Text>
      </div>
      <div
        style={{
          maxHeight: "min(420px, 65vh)",
          overflowY: "auto",
          overflowX: "hidden",
          borderLeft: "1px solid #e8e8e8",
          paddingLeft: 10,
          marginLeft: 2,
        }}
      >
        <List
          size="small"
          loading={loading}
          dataSource={rows}
          locale={{ emptyText: "No notifications" }}
          renderItem={(item) => (
            <List.Item style={{ opacity: item.isRead ? 0.7 : 1 }}>
              <List.Item.Meta
                title={
                  <span>
                    {!item.isRead ? (
                      <Badge status="processing" style={{ marginRight: 8 }} />
                    ) : null}
                    {item.title || item.type}
                  </span>
                }
                description={
                  <div>
                    <div>{item.body}</div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {item.createdAt ? moment(item.createdAt).fromNow() : ""}
                    </Text>
                  </div>
                }
              />
            </List.Item>
          )}
        />
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
        <Button size="small" onClick={fetchRows}>
          Refresh
        </Button>
      </div>
    </div>
  );
}

