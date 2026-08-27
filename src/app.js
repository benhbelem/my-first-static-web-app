(function () {
  "use strict";

  var STORAGE_KEY = "packagePriceDB";

  var readerEl = document.getElementById("reader");
  var cameraStatus = document.getElementById("camera-status");
  var startBtn = document.getElementById("start-btn");
  var stopBtn = document.getElementById("stop-btn");
  var manualForm = document.getElementById("manual-form");
  var manualInput = document.getElementById("manual-barcode");

  var resultSection = document.getElementById("result-section");
  var resultBarcode = document.getElementById("result-barcode");
  var foundPanel = document.getElementById("found-panel");
  var resultName = document.getElementById("result-name");
  var resultPrice = document.getElementById("result-price");
  var editBtn = document.getElementById("edit-btn");
  var deleteBtn = document.getElementById("delete-btn");

  var saveForm = document.getElementById("save-form");
  var notFoundMsg = document.getElementById("not-found-msg");
  var saveName = document.getElementById("save-name");
  var savePrice = document.getElementById("save-price");
  var cancelSaveBtn = document.getElementById("cancel-save");

  var dbCount = document.getElementById("db-count");
  var dbBody = document.getElementById("db-body");
  var dbEmpty = document.getElementById("db-empty");
  var exportBtn = document.getElementById("export-btn");
  var importInput = document.getElementById("import-input");
  var clearBtn = document.getElementById("clear-btn");

  var html5QrCode = null;
  var scanning = false;
  var currentBarcode = null;

  var NATIVE_BARCODE_FORMATS = [
    "EAN_13", "EAN_8", "UPC_A", "UPC_E", "CODE_128", "CODE_39", "CODE_93", "ITF", "CODABAR", "QR_CODE"
  ];

  function isNative() {
    return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  }

  function getBarcodeScannerPlugin() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.BarcodeScanner;
  }

  // ---------- Persistence ----------

  function loadDB() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (err) {
      return {};
    }
  }

  function saveDB(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  function formatPrice(value) {
    var num = Number(value);
    return "$" + num.toFixed(2);
  }

  // ---------- Product table ----------

  function renderTable() {
    var db = loadDB();
    var barcodes = Object.keys(db).sort();

    dbCount.textContent = barcodes.length;
    dbBody.innerHTML = "";

    if (barcodes.length === 0) {
      dbEmpty.hidden = false;
      return;
    }
    dbEmpty.hidden = true;

    barcodes.forEach(function (barcode) {
      var entry = db[barcode];
      var row = document.createElement("tr");

      var barcodeCell = document.createElement("td");
      barcodeCell.textContent = barcode;

      var nameCell = document.createElement("td");
      nameCell.textContent = entry.name;

      var priceCell = document.createElement("td");
      priceCell.textContent = formatPrice(entry.price);

      var actionsCell = document.createElement("td");
      var viewBtn = document.createElement("button");
      viewBtn.type = "button";
      viewBtn.textContent = "View";
      viewBtn.addEventListener("click", function () {
        showResult(barcode);
      });
      actionsCell.appendChild(viewBtn);

      row.appendChild(barcodeCell);
      row.appendChild(nameCell);
      row.appendChild(priceCell);
      row.appendChild(actionsCell);
      dbBody.appendChild(row);
    });
  }

  // ---------- Result / lookup flow ----------

  function showResult(barcode) {
    currentBarcode = barcode;
    var db = loadDB();
    var entry = db[barcode];

    resultSection.hidden = false;
    resultBarcode.textContent = barcode;

    if (entry) {
      foundPanel.hidden = false;
      saveForm.hidden = true;
      resultName.textContent = entry.name;
      resultPrice.textContent = formatPrice(entry.price);
    } else {
      foundPanel.hidden = true;
      showSaveForm("");
    }

    resultSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function showSaveForm(prefillName, prefillPrice) {
    var db = loadDB();
    var entry = db[currentBarcode];
    notFoundMsg.hidden = !!entry;
    saveForm.hidden = false;
    saveName.value = prefillName !== undefined ? prefillName : (entry ? entry.name : "");
    savePrice.value = prefillPrice !== undefined ? prefillPrice : (entry ? entry.price : "");
    saveName.focus();
  }

  editBtn.addEventListener("click", function () {
    foundPanel.hidden = true;
    showSaveForm();
  });

  deleteBtn.addEventListener("click", function () {
    if (!currentBarcode) return;
    if (!window.confirm("Delete the saved price for this barcode?")) return;
    var db = loadDB();
    delete db[currentBarcode];
    saveDB(db);
    renderTable();
    resultSection.hidden = true;
    currentBarcode = null;
  });

  cancelSaveBtn.addEventListener("click", function () {
    var db = loadDB();
    if (db[currentBarcode]) {
      foundPanel.hidden = false;
      saveForm.hidden = true;
    } else {
      resultSection.hidden = true;
      currentBarcode = null;
    }
  });

  saveForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!currentBarcode) return;

    var db = loadDB();
    db[currentBarcode] = {
      name: saveName.value.trim(),
      price: Number(savePrice.value),
      updatedAt: new Date().toISOString()
    };
    saveDB(db);
    renderTable();
    showResult(currentBarcode);
  });

  manualForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var value = manualInput.value.trim();
    if (!value) return;
    showResult(value);
    manualInput.value = "";
  });

  // ---------- Camera scanning ----------

  function onScanSuccess(decodedText) {
    stopScanning();
    showResult(decodedText);
  }

  function startNativeScan() {
    var BarcodeScanner = getBarcodeScannerPlugin();
    if (!BarcodeScanner) {
      cameraStatus.textContent = "Barcode scanner plugin is unavailable. Use manual entry below.";
      return;
    }

    cameraStatus.textContent = "Opening scanner...";

    BarcodeScanner.isGoogleBarcodeScannerModuleAvailable()
      .then(function (result) {
        if (result && result.available === false) {
          cameraStatus.textContent = "Installing scanner module, please try again shortly...";
          return BarcodeScanner.installGoogleBarcodeScannerModule().then(function () {
            return Promise.reject(new Error("module-installing"));
          });
        }
        return BarcodeScanner.scan({ formats: NATIVE_BARCODE_FORMATS });
      })
      .then(function (result) {
        cameraStatus.textContent = "";
        var barcodes = result && result.barcodes ? result.barcodes : [];
        if (barcodes.length > 0) {
          var value = barcodes[0].rawValue || barcodes[0].displayValue;
          if (value) {
            onScanSuccess(value);
            return;
          }
        }
        cameraStatus.textContent = "No barcode detected. Try again or enter it manually.";
      })
      .catch(function (err) {
        if (err && err.message === "module-installing") return;
        cameraStatus.textContent = "Scan cancelled or failed. Use manual entry below.";
      });
  }

  function startScanning() {
    if (isNative()) {
      startNativeScan();
      return;
    }

    if (typeof Html5Qrcode === "undefined") {
      cameraStatus.textContent = "Camera scanner library failed to load. Use manual entry below.";
      return;
    }

    html5QrCode = new Html5Qrcode("reader");
    var config = {
      fps: 10,
      qrbox: { width: 280, height: 160 },
      formatsToSupport: [
        Html5QrcodeSupportedFormats.EAN_13,
        Html5QrcodeSupportedFormats.EAN_8,
        Html5QrcodeSupportedFormats.UPC_A,
        Html5QrcodeSupportedFormats.UPC_E,
        Html5QrcodeSupportedFormats.CODE_128,
        Html5QrcodeSupportedFormats.CODE_39,
        Html5QrcodeSupportedFormats.ITF,
        Html5QrcodeSupportedFormats.CODABAR,
        Html5QrcodeSupportedFormats.QR_CODE
      ]
    };

    cameraStatus.textContent = "Requesting camera access...";

    html5QrCode
      .start({ facingMode: "environment" }, config, onScanSuccess)
      .then(function () {
        scanning = true;
        cameraStatus.textContent = "Point the camera at a barcode.";
        startBtn.hidden = true;
        stopBtn.hidden = false;
      })
      .catch(function (err) {
        cameraStatus.textContent = "Could not access camera (" + err + "). Use manual entry below.";
      });
  }

  function stopScanning() {
    if (html5QrCode && scanning) {
      html5QrCode
        .stop()
        .then(function () {
          html5QrCode.clear();
        })
        .catch(function () {});
    }
    scanning = false;
    startBtn.hidden = false;
    stopBtn.hidden = true;
    cameraStatus.textContent = "";
  }

  startBtn.addEventListener("click", startScanning);
  stopBtn.addEventListener("click", stopScanning);

  // ---------- Import / export ----------

  exportBtn.addEventListener("click", function () {
    var db = loadDB();
    var blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "package-price-db.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  importInput.addEventListener("change", function () {
    var file = importInput.files[0];
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function () {
      try {
        var imported = JSON.parse(reader.result);
        var db = loadDB();
        Object.keys(imported).forEach(function (barcode) {
          var entry = imported[barcode];
          if (entry && typeof entry.name === "string" && !isNaN(Number(entry.price))) {
            db[barcode] = {
              name: entry.name,
              price: Number(entry.price),
              updatedAt: entry.updatedAt || new Date().toISOString()
            };
          }
        });
        saveDB(db);
        renderTable();
        window.alert("Import complete.");
      } catch (err) {
        window.alert("Could not import file: invalid JSON.");
      }
    };
    reader.readAsText(file);
    importInput.value = "";
  });

  clearBtn.addEventListener("click", function () {
    if (!window.confirm("Delete all saved products? This cannot be undone.")) return;
    localStorage.removeItem(STORAGE_KEY);
    renderTable();
    resultSection.hidden = true;
    currentBarcode = null;
  });

  // ---------- Init ----------

  if (isNative()) {
    readerEl.hidden = true;
    stopBtn.hidden = true;
    startBtn.textContent = "Scan Barcode";
  }

  renderTable();
})();
