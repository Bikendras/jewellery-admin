const jsonConfig = {
  API_URL: "http://localhost:5000/api",
  WEBSITE_URL: "http://localhost:3000",
  IMG_URL: "http://localhost:5000",
  // API_URL: "https://jewellery-admin-vercel.vercel.app/api",
  // WEBSITE_URL: "https://jewellery-admin-vercel.vercel.app",
  // IMG_URL: "https://jewellery-admin-vercel.vercel.app",

  maillerConfig: {
    // host: 'smtp.gmail.com',
    // port: 465,
    // secure: true,
    // tls: { rejectUnauthorized: true },
    service: "Gmail",
    auth: {
      user: "noreplyexamplemail@gmail.com",
      pass: "noraplymailpassword",
    },
  },

  languageData: [
    {
      languageId: "english",
      locale: "en",
      name: "English",
      icon: "us",
    },
    {
      languageId: "turkish",
      locale: "tr",
      name: "Türkçe",
      icon: "tr",
    },
  ],

  defaultLanguage: {
    languageId: "english",
    locale: "en",
    name: "English",
    icon: "us",
  },
};

if (process.env.NODE_ENV == "development") {
  jsonConfig.API_URL = "http://localhost:5000/api";
  jsonConfig.WEBSITE_URL = "http://localhost:5000";
  jsonConfig.IMG_URL = "http://localhost:5000";
  // jsonConfig.API_URL = "https://jewellery-admin-vercel.vercel.app/api"
  // jsonConfig.WEBSITE_URL = "https://jewellery-admin-vercel.vercel.app"
  // jsonConfig.IMG_URL = "https://jewellery-admin-vercel.vercel.app"
}

module.exports = jsonConfig;
