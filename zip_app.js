var http = require('http');
var url = require('url');
var qs = require('querystring');
var fs = require('fs');
const MongoClient = require('mongodb').MongoClient;
const connStr = process.env.MONGO_URL || "mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority";
var port = process.env.PORT || 8080;

//create a Multiple View Web App
http.createServer(function (req, res) {
  res.writeHead(200, {'Content-Type': 'text/html'});
  var urlObj = url.parse(req.url, true);
  var path = urlObj.pathname;

  //in the "home" view present an HTML form with a text input field that asks the user to enter a place or a zip code plus a submit button.
  if (path == "/")
  {
    var file = "home.html";
    fs.readFile(file, function(err, homeView) {
      if (err) {
        res.write("Error loading home view");
        return res.end();
      }
      res.write(homeView);
      res.end();
    });
  }
  // The form action should be directed to a view called "process".
  else if (path == "/process")
  {
    // read the form data
    var body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () =>
    {
      var search = qs.parse(body).search;
      if (search == undefined) search = urlObj.query.search;
      if (search == undefined) search = "";
      search = search.trim();
      lookup(search, res);
    });
  }
  else
  {
    res.write("Unknown page request<br/><a href='/'>Home</a>");
    res.end();
  }
}).listen(port);

console.log("Server running on port " + port);

async function lookup(search, res) {
  const client = new MongoClient(connStr);
  try {
    await client.connect();
    var dbo = client.db("zipdb");
    var coll = dbo.collection("places");

    // Determine whether the user entered a place or a zip code (check the first character to see if its a number)
    var theQuery;
    if (search != "" && !isNaN(search.charAt(0))) {
      console.log("Searching for zip code: " + search);
      theQuery = { zips: search };
    }
    else {
      console.log("Searching for place: " + search);
      var escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      theQuery = { place: new RegExp("^" + escaped + "$", "i") };
    }

    // Look up the corresponding data in the database and display the place and all zip codes associated with it
    const options = { projection: { _id: 0, place: 1, zips: 1 } };
    const items = await coll.find(theQuery, options).toArray();

    res.write("<h2>Results for: " + escapeHtml(search) + "</h2>");
    if (search == "" || items.length == 0) {
      // in the console
      console.log("No results found for: " + search);
      // in a server (+5pts e/c)
      res.write("No results found.<br/>");
    }
    else {
      for (var i = 0; i < items.length; i++) {
        // in the console
        console.log("Place: " + items[i].place + " - Zip codes: " + items[i].zips.join(", "));
        // in a server (+5pts e/c)
        res.write("<b>Place:</b> " + escapeHtml(items[i].place) + "<br/>");
        res.write("<b>Zip codes:</b> " + escapeHtml(items[i].zips.join(", ")) + "<br/><br/>");
      }
    }
  }
  catch (err) {
    console.log("Database error: " + err);
    res.write("Database error.<br/>");
  }
  finally {
    await client.close();
    res.write("<br/><a href='/'>Search again</a>");
    res.end();
  }
}

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
