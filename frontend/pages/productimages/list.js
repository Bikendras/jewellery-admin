import { useEffect, useState } from "react";
import Link from "next/link";
import Router from "next/router";
import {
  Select,
  Space,
  message,
  Image,
  Table,
  Popconfirm,
  Button,
  Modal,
} from "antd";
import {
  EditOutlined,
  DeleteOutlined,
  AppstoreAddOutlined,
} from "@ant-design/icons";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL, IMG_URL } from "../../config/config";
import router from "next/router";
import { useIntl } from "react-intl";
import IntlMessages from "../../util/IntlMessages";
import Date from "../../app/components/Date";
import ReactPlayer from "react-player";
import { formatBindingSummary } from "../../util/productImageBindings";

const Default = ({ getData = [] }) => {
  const intl = useIntl();
  const [data, seTdata] = useState(getData);
  const [dataProducts, seTdataProducts] = useState([]);
  const [lockedProductLabel, setLockedProductLabel] = useState("");
  const [loading, setLoading] = useState(true);
  const { user } = useSelector(({ login }) => login);
  const { role } = user;
  const { id } = router.query;
  const productId = typeof id === "string" ? id : Array.isArray(id) ? id[0] : undefined;

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");

  const isAbsoluteUrl = (value) =>
    typeof value === "string" && /^https?:\/\//i.test(value);

  const resolveMediaSrc = (value) => {
    if (!value) return "";
    if (isAbsoluteUrl(value)) return value;
    return IMG_URL + value;
  };

  const columns = [
    {
      title: intl.messages["app.pages.common.order"],
      dataIndex: "order",
      key: "order",
    },
    {
      title: intl.messages["app.pages.common.title"],
      dataIndex: "title",
      key: "title",
      render: (text) => <span className="link">{text}</span>,
    },
    {
      title: "Variant",
      key: "variant",
      width: 220,
      render: (_, record) => (
        <span className="text-sm">{formatBindingSummary(record)}</span>
      ),
    },
    {
      title: intl.messages["app.pages.common.image"],
      dataIndex: "image",
      key: "image",
      render: (text, record) => (
        <>
          {/* { 
            record.mimeType.includes("video") &&
            <video width="320" height="240" controls>
              <source src={IMG_URL + record.image} type={record.mimeType} />
              Your browser does not support the video tag.
            </video> 
          
          } */}
          {record.mimeType?.includes("video") ? (
            <div
              className="video-thumb-wrap"
              style={{
                position: "relative",
                display: "inline-block",
                cursor: "pointer",
                lineHeight: 0,
              }}
              onClick={() => {
                setPreviewUrl(resolveMediaSrc(record.image));
                setPreviewOpen(true);
              }}
            >
              <ReactPlayer
                url={resolveMediaSrc(record.image)}
                height="fit-content"
                width="100px"
              />
              <div class="ant-image-mask">
                <div class="ant-image-mask-info">
                  <span role="img" aria-label="eye" class="anticon anticon-eye">
                    <svg
                      viewBox="64 64 896 896"
                      focusable="false"
                      data-icon="eye"
                      width="1em"
                      height="1em"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M942.2 486.2C847.4 286.5 704.1 186 512 186c-192.2 0-335.4 100.5-430.2 300.3a60.3 60.3 0 000 51.5C176.6 737.5 319.9 838 512 838c192.2 0 335.4-100.5 430.2-300.3 7.7-16.2 7.7-35 0-51.5zM512 766c-161.3 0-279.4-81.8-362.7-254C232.6 339.8 350.7 258 512 258c161.3 0 279.4 81.8 362.7 254C791.5 684.2 673.4 766 512 766zm-4-430c-97.2 0-176 78.8-176 176s78.8 176 176 176 176-78.8 176-176-78.8-176-176-176zm0 288c-61.9 0-112-50.1-112-112s50.1-112 112-112 112 50.1 112 112-50.1 112-112 112z"></path>
                    </svg>
                  </span>
                  Preview
                </div>
              </div>
            </div>
          ) : (
            <Image src={resolveMediaSrc(record.image)} height={80} />
          )}
        </>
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
      key: "_id",
      width: 360,
      render: (text, record) => (
        <span className="link ant-dropdown-link">
          {role["productimages/id"] ? (
            <Link href={"/productimages/" + record._id}>
              <a>
                {" "}
                <EditOutlined
                  style={{
                    fontSize: "150%",
                    marginLeft: "15px",
                    color: "#1890ff",
                  }}
                />
              </a>
            </Link>
          ) : (
            ""
          )}
          {role["productimagesdelete"] ? (
            <>
              {record.children ? (
                ""
              ) : (
                <Popconfirm
                  placement="left"
                  title={intl.messages["app.pages.common.youSure"]}
                  onConfirm={() => deleteData(record._id, record.image, productId)}
                >
                  <a>
                    <DeleteOutlined
                      style={{
                        fontSize: "150%",
                        marginLeft: "15px",
                        color: "red",
                      }}
                    />{" "}
                  </a>
                </Popconfirm>
              )}
            </>
          ) : (
            ""
          )}
        </span>
      ),
    },
  ];

  const getDataFc = (productId) => {
    setLoading(true);
    axios
      .get(API_URL + "/productimages")
      .then((res) => {
        const rows = Array.isArray(res.data) ? res.data : res.data?.data ?? [];
        if (productId) {
          seTdata(rows.filter((x) => (x.product_id?._id ?? x.product_id) == productId));
        } else {
          seTdata(rows);
        }
      })
      .catch((err) => {
        console.log(err);
        seTdata([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!router.isReady) return;
    getDataFc(productId);
    if (productId) {
      axios
        .get(`${API_URL}/products/${productId}`)
        .then((res) => {
          const row = res.data;
          const code = row?.variant_products?.[0]?.productCode;
          const name = row?.productName || "";
          setLockedProductLabel([code, name].filter(Boolean).join(" — ") || productId);
        })
        .catch(() => setLockedProductLabel(productId));
    } else {
      setLockedProductLabel("");
      getDataProducts();
    }
  }, [router.isReady, productId]);

  const getDataProducts = () => {
    axios
      .get(`${API_URL}/products`)
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : res.data?.data ?? [];
        if (list.length > 0) {
          const dataManipulate = [];
          for (const i in list) {
            const row = list[i];
            if (!row?.variant_products?.[0]) continue;
            dataManipulate.push({
              label: row.variant_products[0].productCode + " - " + row.productName,
              value: row._id,
            });
          }
          seTdataProducts(dataManipulate);
        }
      })
      .catch((err) => console.log(err));
  };

  const deleteData = (id, imagePath = 0, quertId) => {
    console.log(quertId);

    axios.delete(`${API_URL}/productimages/${id}`).then(() => {
      message.success(intl.messages["app.pages.common.deleteData"]);
      getDataFc(quertId);
      Router.push("/productimages/list?id=" + quertId);
    });

    if (imagePath != 0 && !isAbsoluteUrl(imagePath)) {
      axios
        .post(`${API_URL}/upload/deleteproductimage`, { path: imagePath })
        .then(() => {
          message.success(intl.messages["app.pages.common.deleteData"]);
          getDataFc(quertId);
          Router.push("/productimages/list?id=" + quertId);
        });
    }
  };

  return (
    <div>
      <IntlMessages id="app.pages.productimages.product" /> :{" "}
      {productId ? (
        <span className="w-50 inline-block font-medium">{lockedProductLabel || "…"}</span>
      ) : (
        <Select
          placeholder={intl.messages["app.pages.common.pleaseSelect"]}
          options={dataProducts}
          onChange={(nextId) => {
            getDataFc(nextId);
            Router.push("/productimages/list?id=" + nextId);
          }}
          className=" w-50"
        />
      )}
      <div className="w-full">
        {role["productimages/add"] ? (
          <Space className="float-right" size={10}>
            <Link
              href={
                productId
                  ? "/productimages/add?id=" + productId
                  : "/productimages/add"
              }
            >
              <Button
                type="primary"
                className="addbtn"
                icon={<AppstoreAddOutlined />}
              >
                <IntlMessages id="app.pages.common.create" />
              </Button>
            </Link>
            <Button onClick={() => Router.push("/products/list")}>
              Cancel
            </Button>
          </Space>
        ) : (
          ""
        )}

        <Table
          title={() => intl.messages["app.pages.productimages.list"]}
          columns={columns}
          pagination={{ position: "bottom", defaultPageSize: 50 }}
          dataSource={data}
          expandable={{ defaultExpandAllRows: true }}
          rowKey="_id"
          loading={
            loading
              ? {
                  spinning: true,
                  tip: intl.formatMessage({
                    id: "app.pages.productimages.loading",
                    defaultMessage: "Loading product images…",
                  }),
                }
              : false
          }
        />
      </div>
      <Modal
        title="Preview"
        visible={previewOpen}
        footer={null}
        onCancel={() => {
          setPreviewOpen(false);
          setPreviewUrl("");
        }}
        destroyOnClose
      >
        <video src={previewUrl} controls style={{ width: "100%" }} />
      </Modal>
      <style jsx>{`
        .video-preview-mask {
          position: absolute;
          top: 0;
          right: 0;
          bottom: 0;
          left: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #fff;
          background: rgba(0, 0, 0, 0.5);
          cursor: pointer;
          opacity: 0;
          transition: opacity 0.3s;
        }
        .video-preview-mask:hover {
          opacity: 1;
        }
      `}</style>
    </div>
  );
};

Default.getInitialProps = async ({ req, query }) => {
  if (!req?.headers?.cookie) {
    return {};
  } else {
    const res = await axios.get(API_URL + "/productimages", {
      headers: req ? { cookie: req.headers.cookie } : undefined,
    });

    const dataManipulate = res.data;

    if (query.id) {
      const qid = query.id;
      return {
        getData: Array.isArray(dataManipulate)
          ? dataManipulate.filter((x) => {
              const pid = x.product_id?._id ?? x.product_id;
              return String(pid) === String(qid);
            })
          : [],
      };
    } else {
      return { getData: dataManipulate };
    }
  }
};

export default Default;
