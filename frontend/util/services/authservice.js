import { API_URL } from "../../config/config";
import axios from "axios";
export default {
  login: (user) => {
    return axios
      .post(`${API_URL}/users/login`, user)
      .then((res) => {
        return res.data;
      })
      .catch((err) => {
        const data = err?.response?.data;
        return {
          isAuthenticated: false,
          messagge: data?.messagge,
          user: { username: "", role: "", id: "", name: "", image: "" },
        };
      });
  },

  register: (user) => {
    return axios
      .post(`${API_URL}/users/register`, user)
      .then((res) => {
        return res.data;
      })
      .catch((err) => {
        return {
          error: err,
        };
      });
  },
  logout: (fcmToken) => {
    return axios
      .get(`${API_URL}/users/logout`, {
        params: fcmToken ? { fcmToken } : undefined,
      })
      .then((res) => {
        return res.data;
      })
      .catch((err) => {
        return {
          error: err,
        };
      });
  },
  isAuthenticated: () => {
    return axios
      .get(`${API_URL}/users/authenticated`)
      .then((res) => {
        return res.data;
      })
      .catch((err) => {
        return {
          isAuthenticated: false,
          user: { username: "", role: "", id: "", name: "", image: "" },
        };
      });
  },
};
