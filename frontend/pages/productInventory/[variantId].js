import { useEffect } from "react";
import router from "next/router";
import axios from "axios";
import { API_URL } from "../../config/config";

/** Legacy URL → product inventory overview. */
const Default = () => {
  const { variantId } = router.query;

  useEffect(() => {
    if (!variantId) return;
    axios
      .get(`${API_URL}/productInventory/sku/${variantId}/product`)
      .then((res) => {
        const pid = res.data?.productId;
        if (pid) router.replace(`/productInventory/product/${pid}`);
      })
      .catch((err) => console.log(err));
  }, [variantId]);

  return null;
};

export default Default;
