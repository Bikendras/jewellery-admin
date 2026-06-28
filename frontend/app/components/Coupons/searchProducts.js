import axios from "axios";
import { useState, useEffect } from "react";
import { API_URL } from "../../../config/config";
import { Drawer } from "antd";
import { Table } from "ant-table-extensions";
import { useIntl } from "react-intl";
import Price from "../Price";
import Date from "../Date";

const Default = (props) => {
  const {
    openDrawer,
    setOpenDrawer,
    selectedProducts,
    selectedDate,
    onSelectChange,
    onBulkUpdate,
    allowProductsWithOffers = true,
  } = props;

  const intl = useIntl();
  const [productList, setProductList] = useState([]);
  const [adminProductFilter, setAdminProductFilter] = useState([]);
  const [materialFilters, setMaterialFilters] = useState([]);
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);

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
    const filterOptions = [{ text: "Diamond", value: "Diamond" }];
    const metalFilters = adminProductFilter
      .find((filter) => filter.shortName === "metals")
      ?.options.map((option) => ({ text: option.label, value: option.label }));
    const stoneFilters = adminProductFilter
      .find((filter) => filter.shortName === "stones")
      ?.options.map((option) => ({ text: option.label, value: option.label }));
    if (metalFilters?.length > 0) {
      filterOptions.push(...metalFilters);
    }
    if (stoneFilters?.length > 0) {
      filterOptions.push(...stoneFilters);
    }
    setMaterialFilters(filterOptions);
  };

  const showOfferDetails = (offer) => {
    const defaultDisplay = offer.offer.display;
    const discount =
      defaultDisplay == "percent" ? (
        offer.offerPercent + "%"
      ) : (
        <Price data={offer.offerValue} />
      );
    return (
      <div className="offerListOfferDetails">
        <div>
          <span>{offer.offer.name}</span>
          <span>({discount} off)</span>
        </div>
        <div>
          <Date data={offer.offer.offerPeriod[0]} /> to <Date data={offer.offer.offerPeriod[1]} />
        </div>
      </div>
    );
  };

  const columns = [
    {
      title: "P. Code",
      dataIndex: "productCode",
      key: "productCode",
      render: (text) => <span className="link">{text}</span>,
      sorter: (a, b) => a.productCode.localeCompare(b.productCode),
    },
    {
      title: "P. Name",
      width: 200,
      dataIndex: "productName",
      key: "productName",
      render: (text, record) => (
        <div>
          <div className="link">{text}</div>
          {record.offer && showOfferDetails(record.offer)}
        </div>
      ),
      sorter: (a, b) => a.productName.localeCompare(b.productName),
    },
    {
      title: "Cat.",
      dataIndex: "category",
      key: "category",
      render: (text) => <span className="link">{text}</span>,
      filters: adminProductFilter
        .find((filter) => filter.shortName === "categories")
        ?.options.map((option) => ({ text: option.label, value: option.value })),
      onFilter: (value, record) => record.categoryId.indexOf(value) === 0,
      sorter: (a, b) => a.category.localeCompare(b.category),
    },
    {
      title: "Item",
      dataIndex: "materials",
      key: "materials",
      render: (text) => <span className="link">{text?.join(", ")}</span>,
      filters: materialFilters,
      onFilter: (value, record) => record.materials.includes(value),
    },
    {
      title: intl.messages["app.pages.common.price"],
      dataIndex: "sellingPrice",
      key: "sellingPrice",
      render: (text) => <Price data={text} />,
      sorter: (a, b) => a.price - b.price,
    },
  ];

  const getProducts = () => {
    if (!selectedDate || !selectedDate[0] || !selectedDate[1]) {
      setProductList([]);
      return;
    }
    const selectedProductIds = (selectedProducts || []).map((product) => product.variant);
    axios
      .post(API_URL + "/products/offerSearch", {
        selected: selectedProductIds,
        selectedDate: selectedDate,
      })
      .then((response) => {
        if (response.data.length > 0) {
          const dbProductList = response.data.map((variant) => {
            const product = variant.product;
            const isDiamond = variant.productDiamondComponents.length > 0 ? true : null;
            const materialMetal = variant.metalType.map((metal) => metal.name);
            const materialStone = variant.stoneType.map((stone) => stone.name);
            const materials = [];
            if (isDiamond) materials.push("Diamond");
            if (materialMetal.length > 0) materials.push(...materialMetal);
            if (materialStone.length > 0) materials.push(...materialStone);
            return {
              _id: variant._id,
              productCode: variant.productCode,
              productName: product.productName,
              mrp: variant.price,
              sellingPrice: variant.finalPrice,
              category: product.categories_id.title,
              categoryId: product.categories_id._id,
              materials,
              offer: variant.offers,
            };
          });
          setProductList(dbProductList);
        } else {
          setProductList([]);
        }
      })
      .catch((err) => console.log(err));
  };

  useEffect(() => {
    getProductFilters();
  }, []);

  useEffect(() => {
    getProducts();
  }, [selectedProducts, selectedDate]);

  useEffect(() => {
    setSelectedRowKeys((selectedProducts || []).map((selectedProduct) => selectedProduct.key));
  }, [selectedProducts]);

  useEffect(() => {
    updateMaterialFilter();
  }, [adminProductFilter]);

  const dateReady = selectedDate && selectedDate[0] && selectedDate[1];

  return (
    <Drawer
      title="Search Products"
      placement="right"
      onClose={() => setOpenDrawer(false)}
      open={openDrawer}
      size="large"
    >
      {!dateReady ? (
        <p>Select coupon validity dates before searching products.</p>
      ) : (
        <Table
          title={() => `Showing: ${productList.length} Products`}
          columns={columns}
          pagination={{ position: "bottom", pageSize: 8 }}
          dataSource={productList}
          rowKey="_id"
          searchable={true}
          rowSelection={{
            type: "checkbox",
            selectedRowKeys,
            onChange: (selectedKeys, selectedRows, { type }) => {
              if (type === "all" && onBulkUpdate) {
                const newProducts = selectedRows.filter(
                  (row) => !selectedRowKeys.includes(row._id),
                );
                const removedProductKeys = selectedRowKeys.filter(
                  (key) => !selectedKeys.includes(key),
                );
                onBulkUpdate(newProducts, removedProductKeys);
              }
            },
            onSelect: (record, selected) => {
              if (onSelectChange) onSelectChange(record, selected);
            },
            getCheckboxProps: (record) => ({
              disabled: !allowProductsWithOffers && record.offer != null,
            }),
          }}
        />
      )}
    </Drawer>
  );
};

export default Default;
