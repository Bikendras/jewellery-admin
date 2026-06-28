import { useEffect, useState } from "react";
import axios from "axios";
import { API_URL } from "../../../config/config";
import { Button, message } from "antd";

const Default = ({ selectedOrderId, onSuccess }) => {
  const [shipping, setShipping] = useState(false);

  useEffect(() => {
    setShipping(false);
  }, [selectedOrderId]);

  const onCreateShipmentOrder = async () => {
    if (shipping || !selectedOrderId) return;
    setShipping(true);
    try {
      const res = await axios.post(
        `${API_URL}/orders/createShipmentOrder/${selectedOrderId}`,
        { directShipment: true },
      );
      if (res.data.variant == "error") {
        message.error(res.data.messagge);
      } else {
        message.success("Status Updated Successfully");
        onSuccess();
      }
    } catch (err) {
      console.log(err);
      message.error(
        err?.response?.data?.messagge ||
          err?.response?.data?.message ||
          "Failed to ship order",
      );
    } finally {
      setShipping(false);
    }
  };




  return (
    <div>       
        <p>
            Note: By clicking "Ship Order" button, you are shipping order manually and our system will not track any delivery status automatically. You need to update delivered status manually once product is delivered.    
        </p>   
        <Button
          type="primary"
          onClick={onCreateShipmentOrder}
          loading={shipping}
          disabled={shipping}
        >
          Ship Order
        </Button>
    </div>
  );
};

export default Default;
