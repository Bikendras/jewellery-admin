import { useEffect, useMemo, useState } from "react";
import router from "next/router";
import { Table, Typography } from "antd";
import axios from "axios";
import { API_URL } from "../../../config/config";
import moment from "moment";
import {
  buildInventoryVariantSummary,
  sumListDisplayQuantity,
} from "../../../util/inventoryVariantSummary";

const { Title, Text } = Typography;

const Default = ({ getData = null }) => {
  const { productId } = router.query;
  const [product, setProduct] = useState(getData?.product ?? null);
  const [variants, setVariants] = useState(getData?.variants ?? []);
  const [transactions, setTransactions] = useState(getData?.transactions ?? []);

  const summaryRows = useMemo(
    () => buildInventoryVariantSummary(product, variants, transactions),
    [product, variants, transactions],
  );

  const totalDisplayQty = useMemo(
    () => sumListDisplayQuantity(product, variants, transactions),
    [product, variants, transactions],
  );

  const summaryColumns = [
    {
      title: "Variant",
      dataIndex: "label",
      key: "label",
      render: (text) => <span className="link">{text}</span>,
    },
    {
      title: "Qty at create (pieces)",
      dataIndex: "createQty",
      key: "createQty",
      render: (v) => (
        <span className="link">{v != null && v !== "" ? v : "—"}</span>
      ),
    },
    {
      title: "Inventory (+/−)",
      dataIndex: "inventoryNet",
      key: "inventoryNet",
      render: (n) => {
        const v = Number(n) || 0;
        if (v > 0) return <span style={{ color: "#389e0d", fontWeight: 500 }}>+{v}</span>;
        if (v < 0) return <span style={{ color: "#cf1322", fontWeight: 500 }}>{v}</span>;
        return <span className="link">0</span>;
      },
    },
    {
      title: "SKU stock",
      dataIndex: "skuStock",
      key: "skuStock",
      render: (v) => (
        <span className="link">{v != null && v !== "" ? v : "—"}</span>
      ),
    },
    {
      title: "Total",
      dataIndex: "totalQty",
      key: "totalQty",
      render: (v) => <span className="link">{v}</span>,
    },
  ];

  const txColumns = [
    {
      title: "Date",
      dataIndex: "date",
      key: "date",
      render: (text) => (
        <span className="link">{moment(text).format("DD-MMM-YYYY")}</span>
      ),
    },
    {
      title: "Attach to",
      dataIndex: "inventoryBindingLabel",
      key: "inventoryBindingLabel",
      render: (_text, record) => (
        <span className="link">
          {record.inventoryBindingLabel ||
            record?.variant?.productCode ||
            "—"}
        </span>
      ),
    },
    {
      title: "SKU (stock)",
      dataIndex: "variant",
      key: "variantSku",
      render: (_text, record) => (
        <span className="link">{record?.variant?.productCode || "—"}</span>
      ),
    },
    {
      title: "Vendor",
      dataIndex: "vendor",
      key: "vendor",
      render: (_text, record) => (
        <span className="link">{record?.vendor?.name}</span>
      ),
    },
    {
      title: "Quantity",
      dataIndex: "quantity",
      key: "quantity",
      render: (text, record) => {
        const n = Number(text) || 0;
        if (record.transactionType === "dr") {
          return <span style={{ color: "#cf1322", fontWeight: 500 }}>−{n}</span>;
        }
        if (record.transactionType === "cr") {
          return <span style={{ color: "#389e0d", fontWeight: 500 }}>+{n}</span>;
        }
        return <span className="link">{text}</span>;
      },
    },
    {
      title: "Purchase Price",
      dataIndex: "purchasePrice",
      key: "purchasePrice",
      render: (text) => <span className="link">{text ?? ""}</span>,
    },
    {
      title: "Transaction Type",
      dataIndex: "transactionType",
      key: "transactionType",
      render: (text) => (
        <span className="link">
          {text === "cr" ? "cr (add)" : text === "dr" ? "dr (deduct)" : text}
        </span>
      ),
    },
    {
      title: "Note",
      dataIndex: "description",
      key: "description",
      render: (text) => <span className="link">{text ?? ""}</span>,
    },
  ];

  const getDataFc = () => {
    if (!productId) return;
    axios
      .get(`${API_URL}/productInventory/product/${productId}`)
      .then((response) => {
        setProduct(response.data?.product ?? null);
        setVariants(response.data?.variants ?? []);
        setTransactions(response.data?.transactions ?? []);
      })
      .catch((err) => console.log(err));
  };

  useEffect(() => {
    if (!getData && productId) getDataFc();
  }, [productId]);

  const productTitle =
    product?.productName ||
    product?.variant_products?.[0]?.productCode ||
    "Product";

  return (
    <div>
      <Title level={4} style={{ marginBottom: 4 }}>
        {productTitle}
      </Title>
      <Text type="secondary" style={{ display: "block", marginBottom: 16 }}>
        List total qty: <strong>{totalDisplayQty}</strong> (pieces at create + SKU
        stock)
      </Text>

      <Table
        title={() => "Variant stock"}
        columns={summaryColumns}
        pagination={false}
        dataSource={summaryRows}
        rowKey="key"
        style={{ marginBottom: 24 }}
      />

      <Table
        title={() => "Inventory transactions"}
        columns={txColumns}
        pagination={{ position: "bottom", defaultPageSize: 50 }}
        dataSource={transactions}
        rowKey="_id"
      />
    </div>
  );
};

Default.getInitialProps = async ({ req, query }) => {
  if (!req?.headers?.cookie || !query?.productId) {
    return {};
  }
  const res = await axios.get(
    `${API_URL}/productInventory/product/${query.productId}`,
    {
      headers: req ? { cookie: req.headers.cookie } : undefined,
    },
  );
  return { getData: res.data, productId: query.productId };
};

export default Default;
