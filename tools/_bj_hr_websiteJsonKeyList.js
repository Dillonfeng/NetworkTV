if (window.IndependentlyDeploy && window.IsStaticize) {
  const script = document.createElement("script");
  script.id = "websitekey";
  script.src = getUrlKey(location.href);
  script.async = false;
  (document.body || document.head).appendChild(script);
}

function getUrlKey(url) {
  url = url.replace(/pkey=.{10}&?/, "");
  const urlMatchs = url.match(/[^/#.?]{10}[?a-z0-9A-Z_=]*$/);
  let key = "index";
  if (urlMatchs && urlMatchs.length) {
    key = urlMatchs[0];
  }
  return "datahub/website_data/websiteJsonKeyList_" + btoa(key) + ".js";
}
