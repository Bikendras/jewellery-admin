import { useEffect, useState } from "react";
import Link from "next/link";
import Router from "next/router";
import {
  Select,
  message,
  Popconfirm,
  Button,
  Tooltip,
  Radio,
  Modal,
  Image,
  DatePicker,
  Typography,
  Popover
} from "antd";
const { Text } = Typography;
const { RangePicker } = DatePicker;
import { Table, SearchTableInput, ExportTableButton} from "ant-table-extensions";
import {
  EditOutlined,
  DeleteOutlined,
  AppstoreAddOutlined,
  FileExcelOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL, IMG_URL } from "../../../config/config";
import moment from "moment";
import { useIntl } from "react-intl";
import IntlMessages from "../../../util/IntlMessages";
import Price from "../Price";
import PackOrder from "./packOrder"
import TrackOrder from "./trackOrder"
import RefundReturnAmount from "./refundReturnAmount"
import OrderDetailsCommon from "../Order/orderDetailsCommon"
import useAdminOrderPlacedRefresh from "../../../util/useAdminOrderPlacedRefresh";
import { dispatchAdminOrderRefresh } from "../../../util/adminRealtimeEvents";

const RETURN_EXPORT_FIELDS = {
  createdAt: {
    header: "Date",
    formatter: (value) => (value ? moment(value).format("DD-MMM-YY HH:mm") : ""),
  },
  returnNumber: "Return Number",
  "customer.name": {
    header: "Customer",
    formatter: (_value, record) => record?.customer?.name || "",
  },
  total_price: {
    header: "Total Price",
    formatter: (value) => value ?? 0,
  },
  "returnStatus.title": {
    header: "Status",
    formatter: (_value, record) => record?.returnStatus?.title || "",
  },
};
const Default = ({ 
    getData = [],
    showFilters= true,
    dateFilter=null,
    tableTitle,
    showHeading = true,
    viewAll=false

}) => {
  const intl = useIntl();
  const normalizedInitialReturns = Array.isArray(getData) ? getData : [];
  const [data, seTdata] = useState(normalizedInitialReturns);
  const [searchDataSource, setSearchDataSource] = useState(normalizedInitialReturns);
  const [returnsListLoading, setReturnsListLoading] = useState(
    () => normalizedInitialReturns.length === 0
  );
  const [returnStatus, seTreturnStatus] = useState([]);
  const { user } = useSelector(({ login }) => login);
  const { role } = user;
  const canManageOrders = Boolean(role?.["orders/id"] || role?.["orders/add"] || role?.ordersdelete);

  const [showPackOrderModal, setShowPackOrderModal] = useState(false);
  const [showApproveReturnModal, setShowApproveReturnModal] = useState(false);
  const [selectedOrderReason, setSelectedOrderReason] = useState(false);
  const [selectedOrderDescription, setSelectedOrderDescription] = useState(false);
  const [selectedOrderUserImages, setSelectedOrderUserImages] = useState([]);
  const [showRefundAmountModal, setShowRefundAmountModal] = useState(false);
  const [confirmLoadingPackOrder, setConfirmLoadingPackOrder] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [defaultRefundPrice, setDefaultRefundPrice ] = useState(0);
  const [showTrackOrder, setShowTrackOrder] = useState(false)
  const [selectedWayBill, setSelectedWayBill] = useState(null)
  const [openDrawer, setOpenDrawer] = useState(false);
  const [selectedPaymentMode, setSelectedPaymentMode] = useState(null);
  const [approveReturnLoading, setApproveReturnLoading] = useState(false);

  const [returnFilter,setReturnFilter] = useState({
    status:null,
    date: dateFilter
  })

  const columns = [
    {
        title: intl.messages["app.pages.common.date"],
        dataIndex: "createdAt",
        key: "createdAt",
        render: (text) => (
          <Tooltip placement="top" title={moment(text).fromNow()}>
            {moment(text).format("DD-MMM-YY HH:mm")}
          </Tooltip>
        ),
        sorter: (a, b) => a.createdAt > b.createdAt,
    },
    {
      title: "Return Number",
      dataIndex: "returnNumber",
      key: "returnNumber",
      sorter: (a, b) => a.orderNumber.localeCompare(b.orderNumber),
    },
    {
        title: "Customer",
        dataIndex: ["customer","name"],
        key: "customer",
        render: (text, record) => <div>
                                    <Popover content={()=>(
                                      <div>
                                        Name: {record.customer.name}<br />
                                        Mobile: {record.customer.origPhoneInput}<br />
                                        Email: {record.customer.email}<br />
                                      </div>
                                    )} title="Customer Details">
                                      <Button size="small">{record.customer.name}</Button>
                                    </Popover>
                                    
                                  </div>,
    },
    {
      title: intl.messages["app.pages.orders.totalPrice"],
      dataIndex: "total_price",
      key: "total_price",
      render: (text, record) => <Price data = {text} />,
      sorter: (a, b) => a.total_price - b.total_price,
    },
    {
      title: "Status",
      dataIndex: ["returnStatus","title"],
      key: "returnStatus",
      render: (text, record) => text,
      filters: returnStatus.map((option)=>{return{text:option.title, value:option._id}}),
      onFilter: (value, record) => record.returnStatus._id==value,
      sorter: (a, b) => a.returnStatus.title.localeCompare(b.returnStatus.title),
    },
    

    {
      title: intl.messages["app.pages.common.action"],
      key: "_id",
      width: 360,
      render: (text, record) => (
        <span className="link ant-dropdown-link">
          <Button
            className="orderDetailsButton"
            size="small"
            onClick={() => showOrderDetails(record.order?._id || record.order)}
          >
            Order Details
          </Button>
          {canManageOrders && ["pending", "confirmed"].includes(record.returnStatus?.type) ? (
            <Popconfirm
              placement="left"
              title="Are you sure to cancel this request?"
              onConfirm={() => cancelRequest(record._id)}
            >
              <Button size="small">Cancel Request</Button>
            </Popconfirm>
          ) : null}
          {canManageOrders && ["pending"].includes(record.returnStatus?.type) ? (
            <Popconfirm
              placement="left"
              title="Are you sure to approve this request?"
              onConfirm={() =>
                onApproveRequest(record._id, record.reason, record.description, record.userImages)
              }
            >
              <Button size="small">Approve Request</Button>
            </Popconfirm>
          ) : null}
          {/* {
            ["confirmed"].includes(record.returnStatus?.type) &&
            <Button size="small" onClick={()=>packOrder(record._id)}>Pack Order</Button>
          } */}
          {canManageOrders && ["packed"].includes(record.returnStatus?.type) ? (
            <Popconfirm
              placement="left"
              title="Are you sure to mark this order as recieved?"
              onConfirm={() => orderRecieved(record._id)}
            >
              <Button size="small">Mark as Received</Button>
            </Popconfirm>
          ) : null}
          {canManageOrders && ["received"].includes(record.returnStatus?.type) ? (
            <Button size="small" onClick={() => initiateRefund(record._id, record.total_price, record.order)}>
              Initiate Refund
            </Button>
          ) : null}
          {record.waybill && canManageOrders ? (
            <>
              <Button size="small" onClick={() => trackOrder(record.waybill)}>
                Track Order
              </Button>
              <Button size="small" onClick={() => printShipment(record.waybill)}>
                Print Shipment label
              </Button>
              <Button size="small" onClick={() => printManifest(record.waybill)}>
                Print Manifest
              </Button>
            </>
          ) : null}
        </span>
      ),
    },
  ];

  const showOrderDetails = async (orderId) => {
    const normalizedId =
      typeof orderId === "object" && orderId
        ? orderId._id || orderId.id
        : orderId;
    setSelectedOrderId(normalizedId);
    setOpenDrawer(true)
  }

  const cancelRequest = async (orderId)=>{
    axios
      .post(API_URL + "/orders/cancelReturnAdmin/"+orderId)
      .then((res) => {
        if (res.data.variant == "error") {
          message.error(
            res.data.messagge
          );
        } else {
          message.success("Request Cancelled");
          getDataFc();
          dispatchAdminOrderRefresh({ type: "return_cancelled" });
        }
      })
      .catch((err) => console.log(err));
  }
  const onApproveRequest = async (orderId, reason, description, userImages)=>{
    setShowApproveReturnModal(true)
    setSelectedOrderId(orderId)
    setSelectedOrderReason(reason)
    setSelectedOrderDescription(description)
    setSelectedOrderUserImages(userImages)
  }
  const approveRequest = async (orderId) => {
    if (!orderId || approveReturnLoading) return;
    setApproveReturnLoading(true);
    try {
      const res = await axios.post(
        API_URL + "/orders/approveReturnAdmin/" + orderId
      );
      if (res.data.variant == "error") {
        message.error(res.data.messagge);
      } else {
        setShowApproveReturnModal(false);
        message.success("Request Approved");
        getDataFc();
        dispatchAdminOrderRefresh({ type: "return_approved" });
      }
    } catch (err) {
      console.log(err);
      message.error("Failed to approve return");
    } finally {
      setApproveReturnLoading(false);
    }
  };
  const initiateRefund = async (orderId, total_price, orderDetails)=>{
    console.log(orderDetails)
    console.log(orderDetails.payment)
    setDefaultRefundPrice(total_price);
    setSelectedOrderId(orderId)
    setSelectedPaymentMode(orderDetails?.payment?.paymentType)
    setShowRefundAmountModal(true)
  }
  const orderRecieved = async (orderId)=>{
    axios
      .post(API_URL + "/orders/return/markReceived/"+orderId)
      .then((res) => {
        if (res.data.variant == "error") {
          message.error(
            res.data.messagge
          );
        } else {
          message.success("Request Updated");
          getDataFc();
          dispatchAdminOrderRefresh({ type: "return_received" });
        }
      })
      .catch((err) => console.log(err));
  }
  const printShipment = async (wayBill) =>{
    try{
        var axiosResponse = await axios.get(`${API_URL}/logistics/printShipment/${wayBill}`)
        if(axiosResponse && axiosResponse.data){
            var response = axiosResponse.data;
            if(response.success){
              //window.open(response.result,"_blank")
              let alink = document.createElement('a');
              alink.href = response.result;
              alink.download = `label-${wayBill}.pdf`;
              alink.click();
              alink.remove();
            }
        }
    }
    catch(error){
     console.log(error)
    }
}
const printManifest = async (wayBill) =>{
  try{
      var axiosResponse = await axios.get(`${API_URL}/logistics/printManifest/${wayBill}`)
      if(axiosResponse && axiosResponse.data){
          var response = axiosResponse.data;
          if(response.success){
            //window.open(response.result,"_blank")
            let alink = document.createElement('a');
            alink.href = response.result;
            alink.download = `manifest-${wayBill}.pdf`;
            alink.click();
            alink.remove();
          }
      }
  }
  catch(error){
   console.log(error)
  }
}

  const trackOrder = async (waybill)=>{
    setShowTrackOrder(true);
    setSelectedWayBill(waybill)
  }
  const getDataFc = () => {
    setReturnsListLoading(true);
    axios
      .post(API_URL + "/orders/return", returnFilter)
      .then((res) => {
        if (res.data && res.data?.variant != "error") {
          const rows = Array.isArray(res.data) ? res.data : [];
          seTdata(rows);
          setSearchDataSource(rows);
        } else {
          seTdata([]);
          setSearchDataSource([]);
        }
      })
      .catch((err) => {
        console.log(err);
        seTdata([]);
        setSearchDataSource([]);
      })
      .finally(() => setReturnsListLoading(false));
  };

  const getDataStatusFc = (target = "All") => {
    var statusOption = null
    if (target != "All") {
      statusOption = target
    }
    setReturnFilter(returnFilter =>({
      ...returnFilter,
      status: statusOption
    }))
    /* if (target == "All") {
      return getDataFc();
    }
    axios
      .get(API_URL + "/orders/return/status/" + target)
      .then((res) => {
        seTdata(res.data);
        setSearchDataSource(res.data)
      })
      .catch((err) => console.log(err)); */
  };

  const updateDateRange = (dates,dateStrings) => {
    setReturnFilter(returnFilter =>({
      ...returnFilter,
      date: dates
    }))
  };
  const getOrderStatus = () => {
    axios
      .get(API_URL + "/orderstatus/return")
      .then((res) => {
        if (res.data.length > 0) {
          const data = res.data;
          seTreturnStatus(data);
        }
      })
      .catch((err) => console.log(err));
  };

  useEffect(() => {
    getOrderStatus();
  }, []);
  useEffect(() => {
    getDataFc();
  }, [returnFilter]);

  useAdminOrderPlacedRefresh(getDataFc);

  const deleteData = (id, imagePath = 0) => {
    axios.delete(`${API_URL}/orders/${id}`).then(() => {
      message.success(intl.messages["app.pages.common.deleteData"]);
      getDataFc();
      Router.push("/orders/list");
    });

    if (imagePath != 0) {
      axios
        .post(`${API_URL}/upload/deleteproductimage`, { path: imagePath })
        .then(() => {
          message.success(intl.messages["app.pages.common.deleteData"]);
          getDataFc();
          Router.push("/orders/list");
        });
    }
  };

  return (
    <div>
      <>
          
        {
        showHeading &&
            <h5 className="mr-5 ">
                Return Requests
            </h5>
        }

          
          {
            showFilters &&
            <div style={{
                display: "flex",
                justifyContent: "space-between",
                marginBottom: "10px"
                }}
            >
                <Radio.Group
                    defaultValue="All"
                    className=" w-full mr-0 h-0 overflow-hidden sm:h-auto sm:overflow-auto  text-center  mx-auto   "
                    buttonStyle="solid"
                    onChange={(val) => {
                    getDataStatusFc(val.target.value);
                    }}
                >
                    <Radio.Button value="All">
                    <IntlMessages id="app.pages.orders.all" />
                    </Radio.Button>
                    {returnStatus.map((item) => (
                    <Radio.Button ghost key={item._id} value={item._id}>
                        {item.title}
                    </Radio.Button>
                    ))}
                </Radio.Group>

                <RangePicker 
                    allowEmpty={[true, true]}
                    onChange = {updateDateRange}
                    format='DD-MMM-YYYY'
                />
            </div>
            }
          <Table
            loading={
              returnsListLoading
                ? {
                    spinning: true,
                    tip: intl.formatMessage({
                      id: "app.pages.common.loadingList",
                      defaultMessage: "Loading…",
                    }),
                  }
                : false
            }
            title={() => (
                <>
                    {
                        showFilters &&
                        <div style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems:"center"
                          }}
                        >
                          <div>
                            Showing: {searchDataSource.length} Return Orders
                          </div>
                          <ExportTableButton
                            dataSource={searchDataSource}
                            fields={RETURN_EXPORT_FIELDS}
                            columns={null}
                            btnProps={{ type: "default", icon: <FileExcelOutlined /> }}
                            showColumnPicker
                            fileName="Order Details" 
                          >
                            Export to CSV
                          </ExportTableButton>
                
                          <SearchTableInput
                            columns={columns}
                            dataSource={data}
                            setDataSource={setSearchDataSource} 
                            showColumnPicker={true}
                            inputProps={{
                              placeholder: "Search for Return Orders",
                              prefix: <SearchOutlined />,
                            }}
                            fuzzySearch={true}
                            fuseProps={{
                              threshold: 0,
                              ignoreLocation: true
                            }}
                          />
                        </div>
                    }
                    {
                      <div style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems:"center"
                        }}
                      >
                        {tableTitle}
                        {
                          viewAll &&
                          <Link href="/return/list">
                            <a>View All</a>
                          </Link>
                        }
                      </div>
                    }
                </>
              )
                
              }
            columns={columns}
            pagination={{ position: "bottom",  defaultPageSize: 50}}
            dataSource={[...data]}
            expandable={{ defaultExpandAllRows: true }}
            rowKey="_id"
          />

          <Modal
            title="Pack Order"
            visible={showPackOrderModal}
            onOk={() => setConfirmLoadingPackOrder(true)}
            confirmLoading={confirmLoadingPackOrder}
            onCancel={() => setShowPackOrderModal(false)}
            footer={null}
            width={1000}
          >
            <PackOrder 
              selectedOrderId={selectedOrderId}
              onSuccess={()=>{
                setShowPackOrderModal(false);
                getDataFc();
              }}
            />
          </Modal>

          <TrackOrder 
            show = {showTrackOrder}
            setShow = {setShowTrackOrder}
            wayBill = {selectedWayBill}
          />
          <OrderDetailsCommon 
            openDrawer={openDrawer}
            setOpenDrawer={setOpenDrawer}
            selectedOrderId={selectedOrderId}
          />
          <Modal
            title="Initiate Refund"
            visible={showRefundAmountModal}
            onOk={() => setConfirmLoadingPackOrder(true)}
            confirmLoading={confirmLoadingPackOrder}
            onCancel={() => setShowRefundAmountModal(false)}
            footer={null}
          >
            <RefundReturnAmount
              selectedOrderId={selectedOrderId}
              selectedPaymentMode={selectedPaymentMode}
              defaultRefundPrice={defaultRefundPrice}
              onSuccess={()=>{
                setShowRefundAmountModal(false);
                getDataFc();
                dispatchAdminOrderRefresh({ type: "return_refunded" });
              }}
            />
          </Modal>
          <Modal
            title="Approve Return"
            visible={showApproveReturnModal}
            onCancel={() => {
              if (!approveReturnLoading) setShowApproveReturnModal(false);
            }}
            footer={null}
          >
            <div>
              <p><b>Reason:</b> {selectedOrderReason}</p>
              <p><b>Description:</b> {selectedOrderDescription}</p>
              {
                selectedOrderUserImages.length>0 &&
                <>
                  <p><b>User Images</b></p>
                  {
                    selectedOrderUserImages.map((userImage)=>(
                      <Image src={IMG_URL+userImage} width={150}/>
                    ) )
                  }
                  
                </>
               
               
              }
              <div style={{marginTop:10}}>
                <Button
                  type="primary"
                  loading={approveReturnLoading}
                  disabled={approveReturnLoading}
                  onClick={() => approveRequest(selectedOrderId)}
                >
                  Approve
                </Button>
              </div>
              
            </div>
          </Modal>
        </>
    </div>
  );
};


export default Default;
