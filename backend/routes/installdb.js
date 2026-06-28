import express from "express";

import Settings from "../models/settings.model.js";
import settingsData from "../db.json/godachi.settings.json" with { type: "json" };

import Users from "../models/users.model.js";
import usersData from "../db.json/godachi.users.json" with { type: "json" };

import Variants from "../models/variants.model.js";
import variantsData from "../db.json/godachi.variants.json" with { type: "json" };

import Turkey from "../models/turkey.model.js";
import turkeyData from "../db.json/godachi.turkey.json" with { type: "json" };

import Topmenu from "../models/topmenu.model.js";
import topmenuData from "../db.json/godachi.topmenu.json" with { type: "json" };

import Productimages from "../models/productimages.model.js";
import productimagesData from "../db.json/godachi.productimages.json" with { type: "json" };

import Products from "../models/products.model.js";
import productsData from "../db.json/godachi.products.json" with { type: "json" };

import Paymentmethods from "../models/paymentmethods.model.js";
import paymentmethodsData from "../db.json/godachi.paymentmethods.json" with { type: "json" };

import Orderstatus from "../models/orderstatus.model.js";
import orderstatusData from "../db.json/godachi.orderstatus.json" with { type: "json" };

import Orders from "../models/orders.model.js";
import ordersData from "../db.json/godachi.orders.json" with { type: "json" };

import Homeslider from "../models/homeslider.model.js";
import homesliderData from "../db.json/godachi.homeslider.json" with { type: "json" };

import Country from "../models/country.model.js";
import countryData from "../db.json/godachi.country.json" with { type: "json" };

import Categories from "../models/categories.model.js";
import categoriesData from "../db.json/godachi.categories.json" with { type: "json" };

import Cargoes from "../models/cargoes.model.js";
import cargoesData from "../db.json/godachi.cargoes.json" with { type: "json" };

import Brands from "../models/brands.model.js";
import brandsData from "../db.json/godachi.brands.json" with { type: "json" };

const router = express.Router();

router.route("/").get((req, res) => {





  Settings.find().then((val) => {
    if (val.length > 0) {
      console.log("have Settings  ");
    } else {
      const strReplace = JSON.stringify(settingsData)
        .replaceAll(/\\"/g, "")
        .replaceAll("ObjectId(", "")
        .replaceAll(')"', '"')

      Settings.insertMany(JSON.parse(strReplace), function (err) {
        if (err) {
          console.log(err);
        } else {
          console.log("add Settings  data");
        }
      });
    }
  });

  Users.find().then((val) => {
    if (val.length > 0) {
      console.log("have Users  ");
    } else {

      const strReplace = JSON.stringify(usersData)
        .replaceAll(/\\"/g, "")
        .replaceAll("ObjectId(", "")
        .replaceAll(')"', '"')

      Users.insertMany(JSON.parse(strReplace), function (err) {
        if (err) {
          console.log(err);
        } else {
          console.log("add Users  data");
        }
      });
    }
  });

  Variants.find().then((val) => {
    if (val.length > 0) {
      console.log("have Variants  ");
    } else {

      const strReplace = JSON.stringify(variantsData)
        .replaceAll(/\\"/g, "")
        .replaceAll("ObjectId(", "")
        .replaceAll(')"', '"')


      Variants.insertMany(JSON.parse(strReplace), function (err) {
        if (err) {
          console.log(err);
        } else {
          console.log("add Variants  data");
        }
      });
    }
  });

  Turkey.find().then((val) => {
    if (val.length > 0) {
      console.log("have Turkey  ");
    } else {

      const strReplace = JSON.stringify(turkeyData)
        .replaceAll(/\\"/g, "")
        .replaceAll("ObjectId(", "")
        .replaceAll(')"', '"')


      Turkey.insertMany(JSON.parse(strReplace), function (err) {
        if (err) {
          console.log(err);
        } else {
          console.log("add Turkey  data");
        }
      });
    }
  });

  Topmenu.find().then((val) => {
    if (val.length > 0) {
      console.log("have Topmenu  ");
    } else {

      const strReplace = JSON.stringify(topmenuData)
        .replaceAll(/\\"/g, "")
        .replaceAll("ObjectId(", "")
        .replaceAll(')"', '"')


      Topmenu.insertMany(JSON.parse(strReplace), function (err) {
        if (err) {
          console.log(err);
        } else {
          console.log("add Topmenu data");
        }
      });
    }
  });

  Products.find().then((val) => {
    if (val.length > 0) {
      console.log("have Products  ");
    } else {

      const strReplace = JSON.stringify(productsData)
        .replaceAll(/\\"/g, "")
        .replaceAll("ObjectId(", "")
        .replaceAll(')"', '"')



      Products.insertMany(JSON.parse(strReplace), function (err) {
        if (err) {
          console.log(err);
        } else {
          console.log("add Products  data");
        }
      });
    }
  });

  Productimages.find().then((val) => {
    if (val.length > 0) {
      console.log("have Productimages  ");
    } else {

      const strReplace = JSON.stringify(productimagesData)
        .replaceAll(/\\"/g, "")
        .replaceAll("ObjectId(", "")
        .replaceAll(')"', '"')


      Productimages.insertMany(JSON.parse(strReplace), function (err) {
        if (err) {
          console.log(err);
        } else {
          console.log("add Productimages  data");
        }
      });
    }
  });

  Paymentmethods.find().then((val) => {
    if (val.length > 0) {
      console.log("have Paymentmethods  ");
    } else {

      const strReplace = JSON.stringify(paymentmethodsData)
        .replaceAll(/\\"/g, "")
        .replaceAll("ObjectId(", "")
        .replaceAll(')"', '"')


      Paymentmethods.insertMany(JSON.parse(strReplace), function (err) {
        if (err) {
          console.log(err);
        } else {
          console.log("add Paymentmethods  data");
        }
      });
    }
  });

  Orderstatus.find().then((val) => {
    if (val.length > 0) {
      console.log("have Orderstatus  ");
    } else {

      const strReplace = JSON.stringify(orderstatusData)
        .replaceAll(/\\"/g, "")
        .replaceAll("ObjectId(", "")
        .replaceAll(')"', '"')


      Orderstatus.insertMany(JSON.parse(strReplace), function (err) {
        if (err) {
          console.log(err);
        } else {
          console.log("add Orderstatus  data");
        }
      });
    }
  });

  Orders.find().then((val) => {
    if (val.length > 0) {
      console.log("have Orders  ");
    } else {

      const strReplace = JSON.stringify(ordersData)
        .replaceAll(/\\"/g, "")
        .replaceAll("ObjectId(", "")
        .replaceAll(')"', '"')


      Orders.insertMany(JSON.parse(strReplace), function (err) {
        if (err) {
          console.log(err);
        } else {
          console.log("add Orders  data");
        }
      });
    }
  });

  Homeslider.find().then((val) => {
    if (val.length > 0) {
      console.log("have Homeslider  ");
    } else {

      const strReplace = JSON.stringify(homesliderData)
        .replaceAll(/\\"/g, "")
        .replaceAll("ObjectId(", "")
        .replaceAll(')"', '"')


      Homeslider.insertMany(JSON.parse(strReplace), function (err) {
        if (err) {
          console.log(err);
        } else {
          console.log("add Homeslider  data");
        }
      });
    }
  });

  Country.find().then((val) => {
    if (val.length > 0) {
      console.log("have Country  ");
    } else {

      const strReplace = JSON.stringify(countryData)
        .replaceAll(/\\"/g, "")
        .replaceAll("ObjectId(", "")
        .replaceAll(')"', '"')


      Country.insertMany(JSON.parse(strReplace), function (err) {
        if (err) {
          console.log(err);
        } else {
          console.log("add Country  data");
        }
      });
    }
  });

  Categories.find().then((val) => {
    if (val.length > 0) {
      console.log("have Categories  ");
    } else {

      const strReplace = JSON.stringify(categoriesData)
        .replaceAll(/\\"/g, "")
        .replaceAll("ObjectId(", "")
        .replaceAll(')"', '"')



      Categories.insertMany(JSON.parse(strReplace), function (err) {
        if (err) {
          console.log(err);
        } else {
          console.log("add Categories  data");
        }
      });
    }
  });

  Cargoes.find().then((val) => {
    if (val.length > 0) {
      console.log("have Cargoes  ");
    } else {

      const strReplace = JSON.stringify(cargoesData)
        .replaceAll(/\\"/g, "")
        .replaceAll("ObjectId(", "")
        .replaceAll(')"', '"')


      Cargoes.insertMany(JSON.parse(strReplace), function (err) {
        if (err) {
          console.log(err);
        } else {
          console.log("add Cargoes  data");
        }
      });
    }
  });

  Brands.find().then((val) => {
    if (val.length > 0) {
      console.log("have Brands  ");
    } else {

      const strReplace = JSON.stringify(brandsData)
        .replaceAll(/\\"/g, "")
        .replaceAll("ObjectId(", "")
        .replaceAll(')"', '"')


      Brands.insertMany(JSON.parse(strReplace), function (err) {
        if (err) {
          console.log(err);
        } else {
          console.log("add Brands  data");
        }
      });
    }
  });
  res.json({
    messagge: "instalitions okey ",
  });
});

export default router;
