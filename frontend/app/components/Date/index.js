import moment from "moment";

const Default = ({ data, showTime = false }) => {
  const format = showTime ? "DD-MMM-YY HH:mm" : "DD-MMM-YY";
  return <>{data ? moment(data).format(format) : null}</>;
};

export default Default;
