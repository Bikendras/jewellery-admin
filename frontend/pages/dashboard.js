import React, { useEffect, useState } from "react";
import Head from "next/head";
import { Col, Row, Radio } from "antd";
import { useSelector } from "react-redux";
import TotalRevenue from "../app/components/Reporting/Order/TotalRevenue"
import AverageOrderValue from "../app/components/Reporting/Order/AverageOrderValue"
import PaymentSuccessFailure from "../app/components/Reporting/Order/PaymentSuccessFailure";
import DailyTransactions from "../app/components/Reporting/Order/DailyTransactions"
import BestSellingProducts from "../app/components/Reporting/Order/BestSellingProducts";

import DashboardStats from "../app/components/Reporting/Dashboard/DashboardStats";
import OrderList from "../app/components/Order/orderList"
import moment from "moment";
const CrmDashboard = () => {
  const { user } = useSelector(({ login }) => login);
  const [reportingDate, setReportingDate] = useState([
                                                      moment().startOf("day"),
                                                      moment().endOf("day"),
                                                    ]);

  const updateReportingDate = (value)=>{
    if(value=="day"){
      setReportingDate([
        moment().startOf("day"),
        moment().endOf("day"),
      ])
    }
    else if(value=="week"){
      setReportingDate([
        moment().startOf("week"),
        moment().endOf("week"),
      ])
    }
    else if(value=="month"){
      setReportingDate([
        moment().startOf("month"),
        moment().endOf("month"),
      ])
      /* setReportingDate([
        moment().subtract(1,"month").startOf("month"),
        moment().subtract(1,"month").endOf("month"),
      ]) */
    }

  }

  return (
    <React.Fragment>
      <Head>
        <title>Dashboard</title>
      </Head>
      <Radio.Group
        defaultValue="day"
        className=" w-full mr-0 h-0 overflow-hidden sm:h-auto sm:overflow-auto  text-center  mx-auto mb-5   "
        buttonStyle="solid"
        onChange={(val) => {
          updateReportingDate(val.target.value);
        }}
      >
        <Radio.Button value="day">
          Today's Reporting
        </Radio.Button>
        <Radio.Button value="week">
          This Week Reporting
        </Radio.Button>
        <Radio.Button value="month">
          This Month Reporting
        </Radio.Button>
      </Radio.Group>
      <DashboardStats dateFilter= {reportingDate} />
      <Row gutter={[16, 16]}>
        <Col xl={8} lg={8} md={24} sm={24} xs={24} className="dashboard-equal-card-col">
            <TotalRevenue startDate={reportingDate[0]} endDate={reportingDate[1]} />
        </Col>
        <Col xl={8} lg={8} md={24} sm={24} xs={24} className="dashboard-equal-card-col">
            <AverageOrderValue startDate={reportingDate[0]} endDate={reportingDate[1]}/>
        </Col>
        <Col xl={8} lg={8} md={24} sm={24} xs={24} className="dashboard-equal-card-col">
            <PaymentSuccessFailure startDate={reportingDate[0]} endDate={reportingDate[1]} />
        </Col>
      </Row>
      <Row>
        <Col span={24}>
          <OrderList
            getData={[]}
            showFilters={false}
            showHeading={false}
            tableTitle="Orders List"
            dateFilter= {reportingDate}
            viewAll={true}
          />
        </Col>
      </Row>
      <DailyTransactions startDate={reportingDate[0]} endDate={reportingDate[1]} />
      <Row>
        <Col span={12}>
          <BestSellingProducts dateFilter={reportingDate} limit={5} />
        </Col>
      </Row>
    </React.Fragment>
  );
};

export default CrmDashboard;
