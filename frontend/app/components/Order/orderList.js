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
  DatePicker,
  Typography,
  Popover,
  InputNumber,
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
import { API_URL } from "../../../config/config";
import moment from "moment";
import { useIntl } from "react-intl";
import IntlMessages from "../../../util/IntlMessages";
import Price from "../Price";
import PackOrder from "./packOrder"
import UpdateHsn from "./updateHsn"
import DirectShipment from "./directShipment"
import OrderDetailsCommon from "./orderDetailsCommon"
import CancelOrderReasonModal from "./CancelOrderReasonModal"
import TrackOrder from "./trackOrder"
import useAdminOrderPlacedRefresh from "../../../util/useAdminOrderPlacedRefresh";
import { dispatchAdminOrderRefresh } from "../../../util/adminRealtimeEvents";

const getPaymentTypeLabelForExport = (record) => {
  const paymentOptions = [];
  if (record?.payment?.walletAmount > 0) paymentOptions.push("Wallet");
  if (record?.payment?.paymentAmount > 0) {
    paymentOptions.push(record?.payment?.paymentType === "cash" ? "COD" : "Prepaid");
  }
  return paymentOptions.join(", ");
};

const getPaymentStatusLabelForExport = (record) => {
  if (record?.payment?.walletAmount > 0) {
    if (record?.payment?.paymentAmount > 0 && record?.payment?.isPaymentAmountPaid === false) {
      return "Partially Received";
    }
    return "Fully Received";
  }
  return record?.payment?.isPaymentAmountPaid === true ? "Fully Received" : "Not Yet Received";
};

/** Only count refunds that actually completed (not failed gateway attempts). */
const isSuccessfulRefundRow = (row) => {
  if (!row) return false;
  if (row.isRefundAmountPaid === true) return true;
  const status = String(row.paymentGatewayStatus || "").toLowerCase();
  return status === "processed" || status === "pending" || status === "success";
};

/** Cancelled prepaid order with payment received — admin can process refund */
const getCancelRefundRemainingAmount = (record) => {
  const payment = record?.payment;
  if (!payment || payment.paymentType === "cash") return 0;
  const walletPaid = Number(payment.walletAmount) > 0 ? Number(payment.walletAmount) : 0;
  const gatewayPaid =
    Number(payment.paymentAmount) > 0 && payment.isPaymentAmountPaid === true
      ? Number(payment.paymentAmount)
      : 0;
  const paidTotal = walletPaid + gatewayPaid;
  if (paidTotal <= 0) return 0;
  const refunds = record?.refunds || [];
  const refundedTotal = refunds.reduce((sum, row) => {
    if (!isSuccessfulRefundRow(row)) return sum;
    return sum + (Number(row?.totalRefundAmount) || 0);
  }, 0);
  return Math.max(0, paidTotal - refundedTotal);
};

const canProcessCancelRefund = (record) => {
  if (!record?.isCancelled || record?.isDelivered) return false;
  if (record?.isRefunded === true) return false;
  return getCancelRefundRemainingAmount(record) > 0;
};

/** Pending return on an order line: customer raised return, admin can processRefund */
const getPendingReturnForRefund = (record) => {
  const products = record?.products || [];
  for (const p of products) {
    const ret = p?.orderReturn;
    if (!ret || typeof ret !== "object") continue;
    if (ret.isRefunded === true) continue;
    const st = ret.returnStatus?.type;
    if (["refunded", "cancelled"].includes(st)) continue;
    return {
      returnId: ret._id,
      totalPrice: ret.total_price,
      returnNumber: ret.returnNumber,
      status: st,
    };
  }
  return null;
};


const ORDER_EXPORT_FIELDS = {
  createdAt: {
    header: "Date",
    formatter: (value) => (value ? moment(value).format("DD-MMM-YY HH:mm") : ""),
  },
  orderNumber: "Order Number",
  "customer.name": {
    header: "Customer",
    formatter: (_value, record) => record?.customer?.name || "",
  },
  finalPrice: {
    header: "Total Price",
    formatter: (value) => value ?? 0,
  },
  "orderStatus.title": {
    header: "Status",
    formatter: (_value, record) => record?.orderStatus?.title || "",
  },
  paymentType: {
    header: "Payment Type",
    formatter: (_value, record) => getPaymentTypeLabelForExport(record),
  },
  paymentStatus: {
    header: "Payment Status",
    formatter: (_value, record) => getPaymentStatusLabelForExport(record),
  },
  current_logistics_status: {
    header: "Shipment Status",
    formatter: (value) => value || "",
  },
};
const Default = ({ 
    getData = [],
    showFilters= true,
    dateFilter=null,
    tableTitle,
    showHeading = true,
    limit=null,
    viewAll=false
}) => {
  const intl = useIntl();
  const normalizedInitialOrders = Array.isArray(getData) ? getData : [];
  const [data, seTdata] = useState(normalizedInitialOrders);
  const [searchDataSource, setSearchDataSource] = useState(normalizedInitialOrders);
  const [ordersListLoading, setOrdersListLoading] = useState(
    () => normalizedInitialOrders.length === 0
  );
  const [orderStatus, seTorderStatus] = useState([]);
  const { user } = useSelector(({ login }) => login);
  const { role } = user;
  const canManageOrders = Boolean(role?.["orders/id"] || role?.["orders/add"] || role?.ordersdelete);

  const [showPackOrderModal, setShowPackOrderModal] = useState(false);
  const [showHsnModal, setShowHsnModal] = useState(false);
  const [showApproveOrderModal, setShowApproveOrderModal] = useState(false);
  const [showDirectShipmentModal, setShowDirectShipmentModal] = useState(false);
  const [openDrawer, setOpenDrawer] = useState(false);
  const [confirmLoadingPackOrder, setConfirmLoadingPackOrder] = useState(false);
  const [confirmLoadingHsn, setConfirmLoadingHsn] = useState(false);
  const [confirmLoadingDirectShipment, setConfirmLoadingDirectShipment] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [selectedOrderDetails, setSelectedOrderDetails] = useState(null);
  const [actionLoading, setActionLoading] = useState({});

  const [showTrackOrder, setShowTrackOrder] = useState(false)
  const [selectedWayBill, setSelectedWayBill] = useState(null)

  const [refundModalVisible, setRefundModalVisible] = useState(false);
  const [refundTargetRecord, setRefundTargetRecord] = useState(null);
  const [refundAmountValue, setRefundAmountValue] = useState(undefined);
  const [refundTypeValue, setRefundTypeValue] = useState("gateway");
  const [refundSubmitting, setRefundSubmitting] = useState(false);

  const [cancelRefundModalVisible, setCancelRefundModalVisible] = useState(false);
  const [cancelRefundTargetRecord, setCancelRefundTargetRecord] = useState(null);
  const [cancelRefundSubmitting, setCancelRefundSubmitting] = useState(false);
  const [cancelRefundChannel, setCancelRefundChannel] = useState("gateway");

  const [cancelReasonModalVisible, setCancelReasonModalVisible] = useState(false);
  const [cancelReasonTargetRecord, setCancelReasonTargetRecord] = useState(null);

  const openCancelRefundModal = (record) => {
    if (!canProcessCancelRefund(record)) return;
    setCancelRefundTargetRecord(record);
    setCancelRefundChannel("gateway");
    setCancelRefundModalVisible(true);
  };

  const submitCancelOrderRefund = async () => {
    if (!cancelRefundTargetRecord?._id) return;
    setCancelRefundSubmitting(true);
    try {
      const res = await axios.post(
        `${API_URL}/orders/processCancelRefund/${cancelRefundTargetRecord._id}`,
        { refundChannel: cancelRefundChannel }
      );
      if (res?.data?.variant === "error") {
        message.error(res.data.messagge);
      } else {
        message.success(res.data.messagge || "Refund processed");
        setCancelRefundModalVisible(false);
        setCancelRefundTargetRecord(null);
        getDataFc();
        dispatchAdminOrderRefresh({ type: "order_refunded" });
      }
    } catch (e) {
      console.log(e);
      message.error("Refund failed");
    } finally {
      setCancelRefundSubmitting(false);
    }
  };

  const openRefundAcceptModal = (record) => {
    const pending = getPendingReturnForRefund(record);
    if (!pending) return;
    setRefundTargetRecord(record);
    setRefundAmountValue(pending.totalPrice);
    setRefundTypeValue(record?.payment?.paymentType === "cash" ? "wallet" : "gateway");
    setRefundModalVisible(true);
  };

  const submitProcessRefund = async () => {
    if (!refundTargetRecord) return;
    const pending = getPendingReturnForRefund(refundTargetRecord);
    if (!pending) {
      message.error("No pending return on this order");
      return;
    }
    if (!refundAmountValue || refundAmountValue <= 0) {
      message.error("Enter a valid refund amount");
      return;
    }
    setRefundSubmitting(true);
    try {
      const res = await axios.post(`${API_URL}/orders/processRefund/${pending.returnId}`, {
        refundAmount: refundAmountValue,
        refundType: refundTypeValue,
      });
      if (res?.data?.variant === "error") {
        message.error(res.data.messagge);
      } else {
        message.success(res.data.messagge || "Refund processed");
        setRefundModalVisible(false);
        setRefundTargetRecord(null);
        getDataFc();
        dispatchAdminOrderRefresh({ type: "return_refunded" });
      }
    } catch (e) {
      console.log(e);
      message.error("Refund failed");
    } finally {
      setRefundSubmitting(false);
    }
  };
  const setActionLoadingState = (orderId, actionKey, isLoading) => {
    const key = `${orderId}:${actionKey}`;
    setActionLoading((prev) => {
      const next = { ...(prev || {}) };
      if (isLoading) next[key] = true;
      else delete next[key];
      return next;
    });
  };

  const isActionLoading = (orderId, actionKey) => {
    const key = `${orderId}:${actionKey}`;
    return Boolean(actionLoading?.[key]);
  };


  const [orderFilter,setOrderFilter] = useState({
    status:null,
    paymentType: null,
    date: dateFilter,
    limit: limit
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
      title: intl.messages["app.pages.orders.orderNumber"],
      dataIndex: "orderNumber",
      key: "orderNumber",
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
      dataIndex: "finalPrice",
      key: "finalPrice",
      render: (text, record) => <Price data = {text} />,
      sorter: (a, b) => a.finalPrice - b.finalPrice,
    },
    {
      title: "Status",
      dataIndex: ['orderStatus', 'title'],
      key: "status",
      render: (text, record) => text,
      filters: orderStatus.map((option)=>{return{text:option.title, value:option._id}}),
      onFilter: (value, record) => record.orderStatus._id==value,
      sorter: (a, b) => a.orderStatus.title.localeCompare(b.orderStatus.title),
    },
    {
      title: "Payment Type",
      dataIndex: "paymentType",
      key: "paymentType",
      render: (text, record) => {
                                var paymentOptions = [];
                                if(record?.payment?.walletAmount > 0){
                                  paymentOptions.push("Wallet")
                                  
                                }
                                if(record?.payment?.paymentAmount > 0){
                                  paymentOptions.push(record?.payment?.paymentType=="cash"?"COD":"Prepaid")
                                }

                                return(
                                  <div>
                                    {paymentOptions.join(", ")}
                                  </div>
                                )
                                
                              },
      sorter: (a, b) => a?.paymentType?.localeCompare(b?.paymentType),
      filters: [
        {text:"Wallet", value: "wallet"},
        {text:"COD", value: "cash"},
        {text:"Prepaid", value: "gateway"},
      ],
      onFilter: (value, record) => {
        if(record?.payment?.walletAmount > 0 && value=="wallet"){
          return true
        }
        else if(record?.payment?.paymentType == value)
          return true
        return false
      },
    },
    {
      title: "Payment Status",
      dataIndex: "paymentType",
      key: "paymentStatus",
      render: (text, record) => {
                                var paymentReceievedData = {};
                                if(record?.payment?.walletAmount > 0){
                                  if(record?.payment.paymentAmount > 0 && record?.payment?.isPaymentAmountPaid == false){
                                    paymentReceievedData = {
                                      name:"Partially Received",
                                      type:"warning"
                                    }
                                  }
                                  else{
                                    paymentReceievedData = {
                                      name:"Fully Received",
                                      type:"success"
                                    }
                                  }
                                }
                                else{
                                  if(record?.payment?.isPaymentAmountPaid == true){
                                    paymentReceievedData = {
                                      name:"Fully Received",
                                      type:"success"
                                    }
                                  }
                                  else{
                                    paymentReceievedData = {
                                      name:"Not Yet Received",
                                      type:"danger"
                                    }
                                  }
                                }

                                return(
                                  <div>
                                    <Text type={paymentReceievedData.type}>{paymentReceievedData?.name}</Text>
                                  </div>
                                )
                                
                              },
      sorter: (a, b) => a?.paymentType?.localeCompare(b?.paymentType),
      filters: [
        {text:"Fully Received", value: "full"},
        {text:"Partially Received", value: "partial"},
        {text:"Payment Not Received", value: "not"},
      ],
      onFilter: (value, record) => {
        if(record?.payment?.walletAmount > 0){
          if(record?.payment.paymentAmount > 0 && record?.payment?.isPaymentAmountPaid == false){
            if(value=="partial")
              return true
          }
          else{
            if(value=="full")
              return true
            }
        }
        else{
          if(record?.payment?.isPaymentAmountPaid == true){
            if(value=="full")
              return true
          }
          else{
            if(value=="not")
              return true
            }
        }
        return false
      },
    },
    {
      title: "Shipment Status",
      dataIndex: "current_logistics_status",
      key: "current_logistics_status",
      render: (text, record) => text,
      sorter: (a, b) => a?.current_logistics_status?.localeCompare(b?.current_logistics_status),
    },
    {
      title: intl.messages["app.pages.common.action"],
      key: "_id",
      width: 360,
      render: (text, record) => (
        <span className="link ant-dropdown-link">
          {canManageOrders && ["pending", "confirmed"].includes(record.orderStatus?.type) ? (
            <Button
              className="packOrderButton"
              size="small"
              onClick={() => updateHsnCode(record._id)}
            >
              Update HSN Code
            </Button>
          ) : null}

          <Button
            className="orderDetailsButton"
            size="small"
            onClick={() => showOrderDetails(record._id)}
          >
            Order Details
          </Button>

          {canManageOrders && ["pending", "confirmed", "packed", "dispached"].includes(record.orderStatus?.type) ? (
            <Button
              className="cancelOrderButton"
              size="small"
              loading={isActionLoading(record._id, "cancel")}
              disabled={isActionLoading(record._id, "cancel")}
              onClick={() => {
                setCancelReasonTargetRecord(record);
                setCancelReasonModalVisible(true);
              }}
            >
              Cancel Order
            </Button>
          ) : null}

          {canManageOrders && ["pending"].includes(record.orderStatus?.type) ? (
            <Button
              className="approveOrderButton"
              size="small"
              loading={
                isActionLoading(record._id, "approveOpen") ||
                isActionLoading(record._id, "approve") ||
                isActionLoading(record._id, "convertCod") ||
                isActionLoading(record._id, "markPayment")
              }
              disabled={
                isActionLoading(record._id, "approveOpen") ||
                isActionLoading(record._id, "approve") ||
                isActionLoading(record._id, "convertCod") ||
                isActionLoading(record._id, "markPayment")
              }
              onClick={() => onApproveClick(record)}
            >
              Approve Order
            </Button>
          ) : null}

          {canManageOrders && ["confirmed"].includes(record.orderStatus?.type) ? (
            <Button
              className="packOrderButton"
              size="small"
              onClick={() => directShipment(record._id)}
            >
              Direct Shipment
            </Button>
          ) : null}

          {canManageOrders && ["packed"].includes(record.orderStatus?.type) ? (
            <Popconfirm
              placement="left"
              title="Are you sure to mark this order as delivered?"
              onConfirm={() => orderDelivered(record._id)}
              okButtonProps={{
                loading: isActionLoading(record._id, "delivered"),
                disabled: isActionLoading(record._id, "delivered"),
              }}
              cancelButtonProps={{ disabled: isActionLoading(record._id, "delivered") }}
            >
              <Button
                className="markDeliveredButton"
                size="small"
                loading={isActionLoading(record._id, "delivered")}
                disabled={isActionLoading(record._id, "delivered")}
              >
                Mark as Delivered
              </Button>
            </Popconfirm>
          ) : null}
         {/*  {
            ["delivered"].includes(record.orderStatus?.type) &&
            <Button className="returnOrderButton" size="small" onClick={()=>returnOrder(record._id)}>Return Order</Button>
          } */}
          {canManageOrders && canProcessCancelRefund(record) ? (
            <Button
              className="approveOrderButton"
              size="small"
              loading={isActionLoading(record._id, "cancelRefund")}
              disabled={isActionLoading(record._id, "cancelRefund")}
              onClick={() => openCancelRefundModal(record)}
            >
              Refund
            </Button>
          ) : null}
          {canManageOrders && getPendingReturnForRefund(record) ? (
            <Button
              className="approveOrderButton"
              size="small"
              onClick={() => openRefundAcceptModal(record)}
            >
              Refund accept
            </Button>
          ) : null}
          {record.waybill && canManageOrders ? (
            <>
              <Button
                className="trackOrderButton"
                size="small"
                onClick={() => trackOrder(record.waybill)}
              >
                Track Order
              </Button>
              <Button
                className="printShipmentButton"
                size="small"
                loading={isActionLoading(record._id, "printShipment")}
                disabled={isActionLoading(record._id, "printShipment")}
                onClick={() => printShipment(record._id, record.waybill)}
              >
                Print Shipment label
              </Button>
              <Button
                className="printManifestButton"
                size="small"
                loading={isActionLoading(record._id, "printManifest")}
                disabled={isActionLoading(record._id, "printManifest")}
                onClick={() => printManifest(record._id, record.waybill)}
              >
                Print Manifest
              </Button>
            </>
          ) : null}
        </span>
      ),
    },
  ];


  const cancelOrder = async (orderId, { cancelReason, cancelDescription } = {}) => {
    setActionLoadingState(orderId, "cancel", true);
    try {
      const res = await axios.post(API_URL + "/orders/cancelOrderAdmin/" + orderId, {
        cancelReason,
        cancelDescription,
      });
      if (res?.data?.variant == "error") {
        message.error(res.data.messagge);
      } else {
        message.success("Order Updated");
        setCancelReasonModalVisible(false);
        setCancelReasonTargetRecord(null);
        getDataFc();
      }
    } catch (err) {
      console.log(err);
      message.error("Failed to update order");
    } finally {
      setActionLoadingState(orderId, "cancel", false);
    }
  };
  const approveOrder = async (orderId)=>{
    setActionLoadingState(orderId, "approve", true);
    try{
      const res = await axios.post(API_URL + "/orders/approveOrderAdmin/"+orderId);
      if (res?.data?.variant == "error") {
        message.error(res.data.messagge);
      } else {
        message.success("Order Updated");
        getDataFc();
        setShowApproveOrderModal(false);
      }
    }
    catch(err){
      console.log(err);
      message.error("Failed to update order");
    }
    finally{
      setActionLoadingState(orderId, "approve", false);
      setActionLoadingState(orderId, "approveOpen", false);
    }
  }
  const convertToCod = async (orderId) => {
    setActionLoadingState(orderId, "convertCod", true);
    try {
      const res = await axios.post(API_URL + "/orders/convertToCodAdmin/" + orderId);
      if (res?.data?.variant == "error") {
        message.error(res.data.messagge);
      } else {
        message.success("Order Updated");
        getDataFc();
        setShowApproveOrderModal(false);
      }
    } catch (err) {
      console.log(err);
      message.error("Failed to update order");
    } finally {
      setActionLoadingState(orderId, "convertCod", false);
      setActionLoadingState(orderId, "approveOpen", false);
    }
  };
  const markPaymentReceived = async (orderId) => {
    setActionLoadingState(orderId, "markPayment", true);
    try {
      const res = await axios.post(API_URL + "/orders/markPaymentReceivedAdmin/" + orderId);
      if (res?.data?.variant == "error") {
        message.error(res.data.messagge);
      } else {
        message.success("Order Updated");
        getDataFc();
        setShowApproveOrderModal(false);
      }
    } catch (err) {
      console.log(err);
      message.error("Failed to update order");
    } finally {
      setActionLoadingState(orderId, "markPayment", false);
      setActionLoadingState(orderId, "approveOpen", false);
    }
  };
  const onApproveClick = (orderDetails) => {
    setActionLoadingState(orderDetails._id, "approveOpen", true);
    setSelectedOrderId(orderDetails._id);
    setSelectedOrderDetails(orderDetails);
    setShowApproveOrderModal(true);
  };
  const packOrder = async (orderId)=>{
    setSelectedOrderId(orderId)
    setShowPackOrderModal(true)
  }
  const updateHsnCode = async (orderId)=>{
    setSelectedOrderId(orderId)
    setShowHsnModal(true)
  }
  const directShipment = async (orderId)=>{
    setSelectedOrderId(orderId)
    setShowDirectShipmentModal(true)
  }
  const showOrderDetails = async (orderId)=>{
    setSelectedOrderId(orderId)
    setOpenDrawer(true)
  }
  const orderDelivered = async (orderId)=>{
    setActionLoadingState(orderId, "delivered", true);
    try{
      const res = await axios.post(API_URL + "/orders/markDelivered/"+orderId);
      if (res?.data?.variant == "error") {
        message.error(res.data.messagge);
      } else {
        message.success("Order Updated");
        getDataFc();
      }
    }
    catch(err){
      console.log(err);
      message.error("Failed to update order");
    }
    finally{
      setActionLoadingState(orderId, "delivered", false);
    }
  }
  const printShipment = async (orderId, wayBill) =>{
    setActionLoadingState(orderId, "printShipment", true);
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
     message.error("Failed to print shipment label")
    }
    finally{
      setActionLoadingState(orderId, "printShipment", false);
    }
}
const printManifest = async (orderId, wayBill) =>{
  setActionLoadingState(orderId, "printManifest", true);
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
   message.error("Failed to print manifest")
  }
  finally{
    setActionLoadingState(orderId, "printManifest", false);
  }
}
  const returnOrder = async (orderId)=>{
    
  }

  const trackOrder = async (waybill)=>{
    setShowTrackOrder(true);
    setSelectedWayBill(waybill)
  }
  const getDataFc = () => {
    setOrdersListLoading(true);
    axios
      .post(API_URL + "/orders", orderFilter)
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
      .finally(() => setOrdersListLoading(false));
  };

  const getDataStatusFc = (target = "All") => {
    var statusOption = null
    if (target != "All") {
      statusOption = target
    }
    setOrderFilter(orderFilter =>({
      ...orderFilter,
      status: statusOption
    }))
    /* axios
      .get(API_URL + "/orders/status/" + target)
      .then((res) => {
        seTdata(res.data);
        setSearchDataSource(res.data);
      })
      .catch((err) => console.log(err)); */
  };

  const updatePaymentType = (target = "All") => {
    var statusOption = null
    if (target != "All") {
      statusOption = target
    }
    setOrderFilter(orderFilter =>({
      ...orderFilter,
      paymentType: statusOption
    }))
  };
  const updateDateRange = (dates,dateStrings) => {
    console.log(dates)
    console.log(dateStrings)
    setOrderFilter(orderFilter =>({
      ...orderFilter,
      date: dates
    }))
  };

  const getOrderStatus = () => {
    axios
      .get(API_URL + "/orderstatus")
      .then((res) => {
        if (res.data.length > 0) {
          const data = res.data;
          seTorderStatus(data);
        }
      })
      .catch((err) => console.log(err));
  };

  useEffect(() => {
    getOrderStatus();
  }, []);
  useEffect(() => {
    getDataFc();
  }, [orderFilter]);

  useAdminOrderPlacedRefresh(getDataFc);
  
  useEffect(() => {
    setOrderFilter(orderFilter=>({
        ...orderFilter,
        date:dateFilter
    }))
  }, [dateFilter]);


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
    <>
    <CancelOrderReasonModal
      visible={cancelReasonModalVisible}
      orderNumber={cancelReasonTargetRecord?.orderNumber}
      confirmLoading={
        cancelReasonTargetRecord?._id
          ? isActionLoading(cancelReasonTargetRecord._id, "cancel")
          : false
      }
      onCancel={() => {
        if (
          cancelReasonTargetRecord?._id &&
          isActionLoading(cancelReasonTargetRecord._id, "cancel")
        ) {
          return;
        }
        setCancelReasonModalVisible(false);
        setCancelReasonTargetRecord(null);
      }}
      onConfirm={({ cancelReason, cancelDescription }) => {
        if (!cancelReasonTargetRecord?._id) return;
        cancelOrder(cancelReasonTargetRecord._id, {
          cancelReason,
          cancelDescription,
        });
      }}
    />
    <Modal
      title="Process cancel refund"
      visible={cancelRefundModalVisible}
      okText="Process refund"
      confirmLoading={cancelRefundSubmitting}
      onCancel={() => !cancelRefundSubmitting && setCancelRefundModalVisible(false)}
      onOk={() => submitCancelOrderRefund()}
    >
      {cancelRefundTargetRecord && (
        <div>
          <p>
            Order <strong>{cancelRefundTargetRecord.orderNumber}</strong> — cancelled prepaid
            order. Full payment will be refunded to the customer.
          </p>
          <p style={{ marginTop: 12 }}>
            Refund amount:{" "}
            <strong>
              <Price data={getCancelRefundRemainingAmount(cancelRefundTargetRecord)} />
            </strong>
          </p>
          <div style={{ marginTop: 16 }}>
            <div style={{ marginBottom: 8 }}>Refund channel</div>
            <Select
              style={{ width: "100%" }}
              value={cancelRefundChannel}
              onChange={(v) => setCancelRefundChannel(v)}
            >
              <Select.Option value="gateway">
                Gateway (Razorpay — original payment method)
              </Select.Option>
              <Select.Option value="wallet">
                Customer wallet (use if Razorpay balance is insufficient)
              </Select.Option>
            </Select>
          </div>
        </div>
      )}
    </Modal>
    <Modal
      title="Refund accept (process refund)"
      visible={refundModalVisible}
      okText="Process refund"
      confirmLoading={refundSubmitting}
      onCancel={() => !refundSubmitting && setRefundModalVisible(false)}
      onOk={() => submitProcessRefund()}
    >
      {refundTargetRecord && getPendingReturnForRefund(refundTargetRecord) && (
        <div>
          <p>
            Order <strong>{refundTargetRecord.orderNumber}</strong> — Return #{" "}
            <strong>{getPendingReturnForRefund(refundTargetRecord).returnNumber || getPendingReturnForRefund(refundTargetRecord).returnId}</strong>
            <span style={{ marginLeft: 8, opacity: 0.8 }}>
              (status: {getPendingReturnForRefund(refundTargetRecord).status})
            </span>
          </p>
          <div style={{ marginBottom: 12 }}>
            <div>Refund amount (max return total)</div>
            <InputNumber
              min={1}
              style={{ width: "100%" }}
              value={refundAmountValue}
              onChange={(v) => setRefundAmountValue(v)}
            />
          </div>
          <div>
            <div>Refund channel</div>
            <Select style={{ width: "100%" }} value={refundTypeValue} onChange={(v) => setRefundTypeValue(v)}>
              <Select.Option value="gateway">Gateway (Razorpay / prepaid)</Select.Option>
              <Select.Option value="wallet">Wallet (COD)</Select.Option>
            </Select>
          </div>
        </div>
      )}
    </Modal>
    {
        showHeading &&
        <h5 className="mr-5 ">
            <IntlMessages id="app.pages.orders.list" />{" "}
        </h5>
    }
    
    {/* <Select
      defaultValue="All"
      className="w-full float-left mt-3 sm:hidden block"
      onChange={(val) => {
        console.log(val)
        getDataStatusFc(val);
      }}
    >
      <Select.Option value="All">
        <IntlMessages id="app.pages.orders.all" />
      </Select.Option>
      {orderStatus.map((item) => (
        <Select.Option ghost key={item._id} value={item._id}>
          {item.title}
        </Select.Option>
      ))}
    </Select> */}
  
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
          {orderStatus.map((item) => (
            <Radio.Button ghost key={item._id} value={item._id}>
              {item.title}
            </Radio.Button>
          ))}
        </Radio.Group>
        <Radio.Group
          defaultValue="All"
          className=" w-full mr-0 h-0 overflow-hidden sm:h-auto sm:overflow-auto  text-center  mx-auto   "
          buttonStyle="solid"
          onChange={(val) => {
            updatePaymentType(val.target.value);
          }}
        >
          <Radio.Button value="All">
            All
          </Radio.Button>
          <Radio.Button value="cash">
            COD
          </Radio.Button>
          <Radio.Button value="gateway">
            Prepaid
          </Radio.Button>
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
      ordersListLoading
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
                  Showing: {searchDataSource.length} Orders
                </div>
                <ExportTableButton
                  dataSource={searchDataSource}
                  fields={ORDER_EXPORT_FIELDS}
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
                    placeholder: "Search for Orders",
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
                <Link href="/orders/list">
                  <a>View All</a>
                </Link>
              }
            </div>
          }
      </>
    )
      
    }
    columns={columns}
    /* pagination={{ 
      position: "bottom",
      defaultCurrent: pageNumber,
      defaultPageSize: pageSize, 
      onChange:(page, pageSize)=>{
        dispatch(setPageDetails({
          page: page,
          pageSize: pageSize
        }))
      }
    }} */
    dataSource={searchDataSource}
    expandable={{ defaultExpandAllRows: true }}
    rowKey="_id"
  />
   {/*  <Table
      columns={columns}
      //pagination={{ position: "bottom",  defaultPageSize: 50}}
      dataSource={[...data]}
      expandable={{ defaultExpandAllRows: true }}
      rowKey="_id"
    /> */}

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

    <Modal
      title="Update HSN Codes"
      visible={showHsnModal}
      onOk={() => setConfirmLoadingHsn(true)}
      confirmLoading={confirmLoadingHsn}
      onCancel={() => setShowHsnModal(false)}
      footer={null}
      width={1000}
    >
      <UpdateHsn 
        selectedOrderId={selectedOrderId}
        onSuccess={()=>{
          setShowHsnModal(false);
          getDataFc();
        }}
      />
    </Modal>

    <Modal
      title="Direct Shipment"
      visible={showDirectShipmentModal}
      onOk={() => setConfirmLoadingDirectShipment(true)}
      confirmLoading={confirmLoadingDirectShipment}
      onCancel={() => setShowDirectShipmentModal(false)}
      footer={null}
      width={1000}
    >
      <DirectShipment 
        selectedOrderId={selectedOrderId}
        onSuccess={()=>{
          setShowDirectShipmentModal(false);
          getDataFc();
        }}
      />
    </Modal>

    <Modal
      title="Approve Order"
      visible={showApproveOrderModal}
      onCancel={() => {
        setShowApproveOrderModal(false);
        if (selectedOrderId) {
          setActionLoadingState(selectedOrderId, "approveOpen", false);
          setActionLoadingState(selectedOrderId, "approve", false);
          setActionLoadingState(selectedOrderId, "convertCod", false);
          setActionLoadingState(selectedOrderId, "markPayment", false);
        }
      }}
      footer={null}
      width={1000}
    >
      {
        selectedOrderDetails &&
        <div>   
          {
            (selectedOrderDetails.paymentType=="cash" ||
              (selectedOrderDetails?.payment?.paymentType=="gateway" && selectedOrderDetails?.payment?.isPaymentAmountPaid==true)
            ) &&
            <>
              <p>
                Are you sure you want to approve this order?
              </p>
              <Button
                type="primary"
                loading={isActionLoading(selectedOrderId, "approve")}
                disabled={isActionLoading(selectedOrderId, "approve")}
                onClick={() => approveOrder(selectedOrderId)}
              >
                  Approve Order
              </Button>
            </>
          }  
          {
            selectedOrderDetails?.payment?.paymentType=="gateway" && selectedOrderDetails?.payment?.isPaymentAmountPaid==false &&
            <>
              <p>
                This order is a prepaid order and according to our system we haven't received any payment from the customer. Are you sure you want to approve this order?
              </p>
              <Button
                type="primary"
                style={{ marginRight: 8 }}
                loading={isActionLoading(selectedOrderId, "convertCod")}
                disabled={
                  isActionLoading(selectedOrderId, "convertCod") ||
                  isActionLoading(selectedOrderId, "markPayment")
                }
                onClick={() => convertToCod(selectedOrderId)}
              >
                  Yes, connect to COD Order
              </Button>
              <Button
                type="danger"
                loading={isActionLoading(selectedOrderId, "markPayment")}
                disabled={
                  isActionLoading(selectedOrderId, "convertCod") ||
                  isActionLoading(selectedOrderId, "markPayment")
                }
                onClick={() => markPaymentReceived(selectedOrderId)}
              >
                  Yes, we Received online payment
              </Button>
            </>
            
          }    
          
        </div>
      }
      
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
  </>
  );
};



export default Default;
