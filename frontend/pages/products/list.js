import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Router from "next/router";
import {
  message,
  Button,
  Switch,
  Image,
  Modal,
  Input,
  Spin,
  Upload,
  Dropdown,
  Menu,
} from "antd";
import {
  EditOutlined,
  DeleteOutlined,
  AppstoreAddOutlined,
  UploadOutlined,
  CheckOutlined,
  CloseOutlined,
  FileExcelOutlined,
  SearchOutlined,
  FileImageTwoTone,
  VideoCameraTwoTone,
  EyeOutlined,
  PlusCircleOutlined,
  MinusCircleOutlined,
  MoreOutlined,
} from "@ant-design/icons";
import {
  Table,
  SearchTableInput,
  ExportTableButton,
} from "ant-table-extensions";

import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { IMG_URL, API_URL } from "../../config/config";
import Price from "../../app/components/Price";
import { useIntl } from "react-intl";
import IntlMessages from "../../util/IntlMessages";
import Date from "../../app/components/Date";
import ProductFilter from "../../app/components/Product/filters";
import { setPageDetails } from "../../redux/ProductList";
import AddInventory from "../productInventory/add";
import RemoveInventory from "../productInventory/remove";
import { sumListDisplayQuantity } from "../../util/inventoryVariantSummary";

const Default = ({ getData = [] }) => {
  const intl = useIntl();
  const dispatch = useDispatch();
  const [data, seTdata] = useState(getData);
  const [searchDataSource, setSearchDataSource] = useState(data);
  const [total, setTotal] = useState(0);
  const [selectedFilters, setSelectedFilters] = useState({});
  const [serverSearch, setServerSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const { user } = useSelector(({ login }) => login);
  const { pageNumber, pageSize } = useSelector(
    ({ productList }) => productList,
  );
  const role = user?.role ?? {};
  /** Product edit (staff "Edit Data" / `products/id`) */
  const canEditProducts = Boolean(role.superadmin || role["products/id"]);
  /** Product create (staff "Add Data" / `products/add`) */
  const canAddProducts = Boolean(role.superadmin || role["products/add"]);
  /** Bulk import + media upload should require both create and edit on Products */
  const canImportCsvAndUploadProductMedia = canEditProducts && canAddProducts;
  const [adminProductFilter, setAdminProductFilter] = useState([]);
  const [materialFilters, setMaterialFilters] = useState([]);
  const [loading, setLoading] = useState(true);
  const productsFetchGen = useRef(0);
  const pageNumberRef = useRef(pageNumber);
  const pageSizeRef = useRef(pageSize);
  const debouncedSearchRef = useRef(debouncedSearch);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showRemoveModal, setShowRemoveModal] = useState(false);
  const [inventoryProductId, setInventoryProductId] = useState(null);
  const [inventoryPreferredBinding, setInventoryPreferredBinding] =
    useState("");
  const [vendorList, setVendorList] = useState([]);

  const [importingCsv, setImportingCsv] = useState(false);

  const isAbsoluteUrl = (value) =>
    typeof value === "string" && /^https?:\/\//i.test(value);

  const resolveMediaSrc = (value) => {
    if (!value) return "";
    if (isAbsoluteUrl(value)) return value;
    return IMG_URL + value;
  };

  const inferMimeTypeFromPath = (path) => {
    if (!path) return "";
    const s = String(path).split("?")[0].toLowerCase();
    if (s.endsWith(".mp4") || s.endsWith(".mov") || s.endsWith(".webm")) return "video/mp4";
    if (s.endsWith(".gif")) return "image/gif";
    if (s.endsWith(".png")) return "image/png";
    if (s.endsWith(".jpg") || s.endsWith(".jpeg")) return "image/jpeg";
    return "";
  };

  useEffect(() => {
    console.log(pageNumber);
  }, [pageNumber]);
  useEffect(() => {
    pageNumberRef.current = pageNumber;
  }, [pageNumber]);
  useEffect(() => {
    pageSizeRef.current = pageSize;
  }, [pageSize]);
  useEffect(() => {
    debouncedSearchRef.current = debouncedSearch;
  }, [debouncedSearch]);

  const getProductFilters = () => {
    axios
      .post(`${API_URL}/filterMaster/adminProductFilters`)
      .then((res) => {
        if (res.data) {
          setAdminProductFilter(res.data);
        }
      })
      .catch((err) => console.log(err));
  };
  const updateMaterialFilter = () => {
    var filterOptions = [{ text: "Diamond", value: "Diamond" }];
    var metalFilters = adminProductFilter
      .find((filter) => filter.shortName === "metals")
      ?.options.map((option) => {
        return { text: option.label, value: option.label };
      });
    var stoneFilters = adminProductFilter
      .find((filter) => filter.shortName === "stones")
      ?.options.map((option) => {
        return { text: option.label, value: option.label };
      });
    if (metalFilters?.length > 0) {
      filterOptions.push(...metalFilters);
    }
    if (stoneFilters?.length > 0) {
      filterOptions.push(...stoneFilters);
    }

    setMaterialFilters(filterOptions);
  };
  const getVariantPrice = (data) => {
    if (data.length == 1) {
      return <Price data={data[0].grandTotal} />;
    } else if (data.length > 1) {
      const newData = data.sort((a, b) => {
        return a.grandTotal - b.grandTotal;
      });
      return (
        <span>
          {" "}
          <Price data={newData[0].grandTotal} /> -{" "}
          <Price data={newData[data.length - 1].grandTotal} />{" "}
        </span>
      );
    }
  };

  const columns = [
    {
      title: "Image",
      dataIndex: "image",
      key: "image",
      render: (text, record) => {
        const src = resolveMediaSrc(record.image);
        return src ? <Image src={src} height={80} width={80} /> : <></>;
      },
    },
    {
      title: "P. Code",
      dataIndex: "productCodeArray",
      key: "productCodeArray",
      render: (text, record) => {
        return <span className="link">{record.productCode}</span>;
      },
      sorter: (a, b) =>
        (a?.productCode || "").localeCompare(b?.productCode || ""),
    },
    {
      title: "P. Name",
      width: 200,
      dataIndex: "productName",
      key: "productName",
      render: (text) => <span className="link">{text}</span>,
      sorter: (a, b) => a?.productName?.localeCompare(b?.productName),
    },
    {
      title: "Cat.",
      dataIndex: "category",
      key: "category",
      render: (text, record) => {
        return <span className="link">{text}</span>;
      },
      filters: adminProductFilter
        .find((filter) => filter.shortName === "categories")
        ?.options.map((option) => {
          return { text: option.label, value: option.value };
        }),
      onFilter: (value, record) =>
        (record?.categoryId || "").indexOf(value) === 0,
      sorter: (a, b) => a?.category?.localeCompare(b?.category),
    },
    /* {
      title: "Metal",
      dataIndex: "metalComponent",
      key: "metalComponent",
      render: (text, record) => {
        return <span className="link">{text}</span>
      },
      filters: adminProductFilter.find((filter)=>filter.shortName === "metals")?.options
                .map((option)=>{return{text:option.label, value:option.label}}),
      onFilter: (value, record) => record.metalComponent.includes(value),
    },
    {
      title: "Diamond",
      dataIndex: "diamondComponent",
      key: "diamondComponent",
      render: (text, record) => {
        return <span className="link">{text}</span>
      },
    },
    {
      title: "Stone",
      dataIndex: "stoneComponent",
      key: "stoneComponent",
      render: (text, record) => {
        return <span className="link">{text}</span>
      },
      filters: adminProductFilter.find((filter)=>filter.shortName === "stones")?.options
                .map((option)=>{return{text:option.label, value:option.label}}),
      onFilter: (value, record) => record.stoneComponent.includes(value),
    }, */
    {
      title: "Item",
      dataIndex: "materials",
      key: "materials",
      render: (text, record) => {
        return <span className="link">{text?.join(", ")}</span>;
      },
      filters: materialFilters,
      onFilter: (value, record) => record.materials.includes(value),
    },
    {
      title: intl.messages["app.pages.common.price"],
      dataIndex: "price",
      key: "price",
      render: (text, record) => <Price data={text} />,
      sorter: (a, b) => a.price - b.price,
    },
    {
      title: "Quantity",
      dataIndex: "quantity",
      key: "quantity",
      width: 110,
      render: (text) => <span className="link">{text ?? 0}</span>,
      sorter: (a, b) => (a.quantity ?? 0) - (b.quantity ?? 0),
    },
    {
      title: intl.messages["app.pages.common.image"],
      width: 80,
      dataIndex: "imageCount",
      key: "imageCount",
      render: (text, record) =>
        record.imageCount && (
          <>
            <span className="link">
              {record.imageCount}
              <FileImageTwoTone />,
            </span>
            <span className="link" style={{ marginLeft: "5px" }}>
              {record.videoCount}
              <VideoCameraTwoTone />
            </span>
          </>
        ),
      sorter: (a, b) => a.imageCount - b.imageCount,
    },
    {
      title: "Date",
      dataIndex: "createdAt",
      width: 90,
      key: "createdAt",
      render: (text) => <Date data={text} />,
      sorter: (a, b) => a.createdAt > b.createdAt,
    },
    {
      title: "Verify",
      dataIndex: "isApproved",
      key: "isApproved",
      render: (text, record) =>
        record._id && (
          <span>
            <Switch
              size="small"
              checkedChildren={<CheckOutlined />}
              unCheckedChildren={<CloseOutlined />}
              defaultChecked={text}
              disabled={!canEditProducts}
              onChange={(value) => changeProductApproval(record._id, value)}
            />
          </span>
        ),
      filters: [
        { text: "Approved", value: true },
        { text: "Disapproved", value: false },
      ],
      onFilter: (value, record) => record.isApproved == value,
    },
    {
      title: "Active",
      dataIndex: "isActive",
      key: "isActive",
      render: (text, record) =>
        record._id && (
          <span>
            <Switch
              size="small"
              checkedChildren={<CheckOutlined />}
              unCheckedChildren={<CloseOutlined />}
              defaultChecked={text}
              disabled={!canEditProducts}
              onChange={(value) => changeProductActive(record._id, value)}
            />
          </span>
        ),
      filters: [
        { text: "Active", value: true },
        { text: "Inactive", value: false },
      ],
      onFilter: (value, record) => record.isActive == value,
    },
    {
      title: intl.messages["app.pages.common.action"],
      key: "_id",
      width: 72,
      align: "center",
      render: (text, record) => {
        if (!record._id) return null;

        const menuItems = [];

        if (role["products/id"] && record?._id) {
          menuItems.push(
            <Menu.Item
              key="view-inventory"
              icon={<EyeOutlined style={{ color: "#fa8c16" }} />}
            >
              <Link href={`/productInventory/product/${record._id}`}>
                <a>View inventory</a>
              </Link>
            </Menu.Item>,
          );
        }
        if (
          role["products/id"] &&
          record?.variantId &&
          record?.isDeleted !== true
        ) {
          menuItems.push(
            <Menu.Item
              key="add-inventory"
              icon={<PlusCircleOutlined style={{ color: "#1890ff" }} />}
              onClick={() => {
                setInventoryProductId(record._id);
                setInventoryPreferredBinding("");
                setShowAddModal(true);
              }}
            >
              Add inventory
            </Menu.Item>,
            <Menu.Item
              key="remove-inventory"
              icon={<MinusCircleOutlined style={{ color: "#ff4d4f" }} />}
              onClick={() => {
                setInventoryProductId(record._id);
                setInventoryPreferredBinding("");
                setShowRemoveModal(true);
              }}
            >
              Remove inventory
            </Menu.Item>,
          );
        }
        if (canImportCsvAndUploadProductMedia) {
          menuItems.push(
            <Menu.Item
              key="upload-images"
              icon={<UploadOutlined style={{ color: "#eb2f96" }} />}
            >
              <Link href={"/productimages/list?id=" + record._id}>
                <a>Upload images/video/gif</a>
              </Link>
            </Menu.Item>,
          );
        }
        if (role["products/id"]) {
          menuItems.push(
            <Menu.Item
              key="edit"
              icon={<EditOutlined style={{ color: "#1890ff" }} />}
            >
              <Link href={"/products/" + record._id}>
                <a>Edit product</a>
              </Link>
            </Menu.Item>,
          );
        }
        if (role["productsdelete"]) {
          menuItems.push(
            <Menu.Item
              key="delete"
              danger
              icon={<DeleteOutlined />}
              onClick={() => {
                Modal.confirm({
                  title: intl.messages["app.pages.common.sureToDelete"],
                  okText: intl.messages["app.pages.common.yes"] || "OK",
                  cancelText: intl.messages["app.pages.common.no"] || "Cancel",
                  onOk: () => deleteData(record._id),
                });
              }}
            >
              Delete
            </Menu.Item>,
          );
        }

        if (menuItems.length === 0) {
          return null;
        }

        const menu = <Menu selectable={false}>{menuItems}</Menu>;

        return (
          <Dropdown overlay={menu} trigger={["click"]} placement="bottomRight">
            <Button
              type="text"
              size="small"
              icon={<MoreOutlined style={{ fontSize: 18, color: "#595959" }} />}
              aria-label="Actions"
            />
          </Dropdown>
        );
      },
    },
  ];

  const getDataFc = () => {
    const gen = ++productsFetchGen.current;
    setLoading(true);
    axios
      .get(API_URL + "/products", {
        params: {
          ...selectedFilters,
          search: debouncedSearch,
          page: pageNumber,
          pageSize,
        },
      })
      .then((response) => {
        if (gen !== productsFetchGen.current) return;
        const apiData = response?.data?.data ?? [];
        const apiTotal = response?.data?.total ?? 0;
        setTotal(apiTotal);

        if (apiData.length > 0) {
          // IMPORTANT: Do not hide products without variants.
          // CSV-imported products may not have `variant_products` yet; still show them in list.
          var dbProductList = (apiData || []).map((product) => {
            var variant = product?.variant_products?.[0] || null;
            const listPrice =
              product.listingGrandTotal != null && Number(product.listingGrandTotal) > 0
                ? Number(product.listingGrandTotal)
                : variant?.grandTotal ?? 0;
            const typeSet = new Set();
            (product.productMetalComponents ?? []).forEach((row) => {
              const typeName = row?.metalType?.name;
              if (typeName) typeSet.add(typeName);
            });
            if (product?.artificialReal === "artificial") {
              typeSet.add("Artificial");
            }
            var materials = [...typeSet];
            var images = product.allImages;
            // Backward-compat: older records may not have mimeType; infer from URL when missing.
            var allVideos = images?.filter((img) => {
              const mt = img?.mimeType || inferMimeTypeFromPath(img?.image);
              return mt?.includes("video");
            });
            var allImages = images?.filter((img) => {
              const mt = img?.mimeType || inferMimeTypeFromPath(img?.image);
              return mt?.includes("image");
            });
            var variantList = product?.variant_products || [];
            const listQuantity =
              product.sellableQuantity != null
                ? Number(product.sellableQuantity) || 0
                : sumListDisplayQuantity(product, variantList);
            return {
              _id: product._id,
              variantId: variant?._id,
              productCode: variant?.productCode || "",
              productCodeArray: variantList.map((variant) => variant?.productCode).filter(Boolean),
              productName: product.productName,
              price: listPrice,
              quantity: listQuantity,
              createdAt: product.createdAt,
              isApproved: product.isApproved,
              isActive: product.isActive,
              seo: product.seo,
              category: product.categories_id?.title ?? "",
              categoryId: product.categories_id?._id ?? "",
              materials: materials,
              imageCount: allImages ? allImages.length : 0,
              videoCount: allVideos ? allVideos.length : 0,
              image:
                (typeof product.defaultListingImage === "string" &&
                  product.defaultListingImage.trim()) ||
                (allImages ? allImages[0]?.image : null),
              isDeleted: product?.isDeleted,
              children:
                (product?.variant_products?.length ?? 0) > 1
                  ? product.variant_products.map((variant) => {
                      return {
                        productCode: variant.productCode,
                        price: variant.grandTotal,
                        quantity:
                          variant?.quantity ?? variant?.inventoryQuantity ?? 0,
                      };
                    })
                  : null,
            };
          });
          seTdata(dbProductList);
          setSearchDataSource(dbProductList);
        } else {
          seTdata([]);
          setSearchDataSource([]);
          setTotal(apiTotal);
        }
      })
      .catch((err) => console.log(err))
      .finally(() => {
        if (gen === productsFetchGen.current) setLoading(false);
      });
  };

  useEffect(() => {
    getProductFilters();
    getVendors();
  }, []);
  useEffect(() => {
    getDataFc();
  }, [pageNumber, pageSize, debouncedSearch]);
  useEffect(() => {
    const t = setTimeout(() => {
      // Only trigger a new fetch if search value actually changed
      if (serverSearch !== debouncedSearchRef.current) {
        setDebouncedSearch(serverSearch);
      }
      // Reset to first page on search change (but don't force a no-op dispatch)
      if (
        serverSearch !== debouncedSearchRef.current &&
        pageNumberRef.current !== 1
      ) {
        dispatch(setPageDetails({ page: 1, pageSize: pageSizeRef.current }));
      }
    }, 500);
    return () => clearTimeout(t);
  }, [serverSearch]);
  useEffect(() => {
    updateMaterialFilter();
  }, [adminProductFilter]);
  const deleteData = (id) => {
    axios.delete(`${API_URL}/products/${id}`).then(() => {
      message.success(intl.messages["app.pages.common.deleteData"]);
      seTdata(data.filter((item) => item._id !== id));
      getDataFc();
      Router.push("/products/list");
    });
  };

  const getVendors = () => {
    axios
      .get(API_URL + "/masters/vendors")
      .then((res) => {
        if (res.data.length > 0) {
          const dataManipulate = [];
          for (const i in res.data) {
            dataManipulate.push({
              label: res.data[i].name,
              value: res.data[i]._id,
            });
          }
          setVendorList(dataManipulate);
        }
      })
      .catch((err) => console.log(err));
  };

  const changeProductApproval = (id, value) => {
    axios.post(`${API_URL}/products/changeApproval/${id}/${value}`).then(() => {
      message.success("Product State Change Successfully");
      getDataFc();
      Router.push("/products/list");
    });
  };
  const changeProductActive = (id, value) => {
    axios.post(`${API_URL}/products/changeActive/${id}/${value}`).then(() => {
      message.success("Product State Change Successfully");
      getDataFc();
      Router.push("/products/list");
    });
  };

  const importCsv = async (file) => {
    try {
      setImportingCsv(true);
      const formData = new FormData();
      formData.append("file", file);

      const resp = await axios.post(
        `${API_URL}/products/import-csv`,
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
        },
      );

      if (resp.data?.failed) {
        const errPreview = (resp.data?.errors || [])
          .slice(0, 3)
          .map((e) => `Row ${e.row}: ${e.message}`)
          .join(" | ");
        message.warning(
          `${resp.data?.messagge || "CSV imported with some errors"}${errPreview ? ` — ${errPreview}` : ""}`,
          8,
        );
      } else {
        message.success(resp.data?.messagge || "CSV imported successfully");
      }
      getDataFc();
    } catch (e) {
      const msg =
        e?.response?.data?.messagge ||
        e?.response?.data?.message ||
        e?.message ||
        "CSV import failed";
      message.error(msg);
    } finally {
      setImportingCsv(false);
    }
  };

  const onFilterChange = (filterName, value) => {
    setSelectedFilters({
      ...selectedFilters,
      [filterName]: value,
    });
  };
  /*   useEffect(() => {
    getDataFc();
  },[selectedFilters]) */
  return (
    <div>
      {role["products/add"] ? (
        <Link href="/products/add">
          <Button
            type="primary"
            className="float-right addbtn"
            icon={<AppstoreAddOutlined />}
          >
            <IntlMessages id="app.pages.common.create" />
          </Button>
        </Link>
      ) : (
        ""
      )}
      {/* <ProductFilter 
        onFilterChange={onFilterChange}
        search={ <SearchTableInput
                    columns={columns}
                    dataSource={data}
                    setDataSource={setSearchDataSource} 
                    inputProps={{
                      placeholder: "Search this table...",
                      prefix: <SearchOutlined />,
                    }}
                  />
              }
      /> */}

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginBottom: "10px",
        }}
      >
        <span>
          <ExportTableButton
            dataSource={data}
            columns={columns}
            btnProps={{ type: "default", icon: <FileExcelOutlined /> }}
            showColumnPicker
            fileName="Product Table"
          >
            Export to CSV
          </ExportTableButton>
          {canImportCsvAndUploadProductMedia ? (
            <Upload
              accept=".csv,text/csv"
              showUploadList={false}
              beforeUpload={(file) => {
                const ok =
                  file.type === "text/csv" ||
                  file.type === "application/vnd.ms-excel" ||
                  (file.name || "").toLowerCase().endsWith(".csv");
                if (!ok) {
                  message.error("Please select a valid .csv file");
                  return Upload.LIST_IGNORE;
                }
                importCsv(file);
                return false;
              }}
            >
              <Button
                type="default"
                icon={<UploadOutlined />}
                loading={importingCsv}
              >
                Import from CSV
              </Button>
            </Upload>
          ) : null}
        </span>

        <Input
          value={serverSearch}
          onChange={(e) => {
            setServerSearch(e.target.value);
          }}
          allowClear
          placeholder="Search..."
          prefix={<SearchOutlined />}
          style={{ maxWidth: 360 }}
        />
      </div>

      <div style={{ position: "relative" }}>
        <Table
          title={() =>
            `Showing: ${searchDataSource.length} Products (Total: ${total})`
          }
          loading={false}
          columns={columns}
          pagination={{
            position: "bottom",
            current: pageNumber,
            pageSize: pageSize,
            total,
            onChange: (page, pageSize) => {
              setLoading(true);
              dispatch(
                setPageDetails({
                  page: page,
                  pageSize: pageSize,
                }),
              );
            },
          }}
          dataSource={searchDataSource}
          expandable={{ defaultExpandAllRows: true }}
          rowKey="_id"
        />

        {loading && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "rgba(255, 255, 255, 0.65)",
              zIndex: 9999,
            }}
          >
            <Spin
              tip={intl.formatMessage({
                id: "app.pages.product.loadingProducts",
                defaultMessage: "Loading products…",
              })}
              size="large"
            />
          </div>
        )}
      </div>

      <Modal
        title="Add Inventory"
        visible={showAddModal}
        onCancel={() => {
          setShowAddModal(false);
          setInventoryProductId(null);
          setInventoryPreferredBinding("");
        }}
        footer={null}
        destroyOnClose
      >
        <AddInventory
          open={showAddModal}
          inventoryProductId={inventoryProductId}
          preferredBindingKey={inventoryPreferredBinding}
          vendorList={vendorList}
          onSuccess={() => {
            setShowAddModal(false);
            setInventoryProductId(null);
            setInventoryPreferredBinding("");
            getDataFc();
          }}
        />
      </Modal>

      <Modal
        title="Remove Inventory"
        visible={showRemoveModal}
        onCancel={() => {
          setShowRemoveModal(false);
          setInventoryProductId(null);
          setInventoryPreferredBinding("");
        }}
        footer={null}
        destroyOnClose
      >
        <RemoveInventory
          open={showRemoveModal}
          inventoryProductId={inventoryProductId}
          preferredBindingKey={inventoryPreferredBinding}
          onSuccess={() => {
            setShowRemoveModal(false);
            setInventoryProductId(null);
            setInventoryPreferredBinding("");
            getDataFc();
          }}
        />
      </Modal>
    </div>
  );
};

Default.getInitialProps = async ({ req }) => {
  if (!req?.headers?.cookie) {
    return {};
  } else {
    const res = await axios.get(API_URL + "/products", {
      headers: req ? { cookie: req.headers.cookie } : undefined,
      params: { page: 1, pageSize: 50 },
    });

    return { getData: res.data?.data ?? [] };
  }
};

export default Default;
