# ZOD SMACC Android app: handoff notes

Personal Android app for the repo owner (a merchant, not a developer; writes short messages, uses
SMACC in Arabic). SMACC (https://sa5.smacc.com) is their cloud accounting system. It has **no public
API**; everything here uses SMACC's internal page calls with the owner's own login session.

## What the owner wants (in their words, most recent first)
0. Build 23 (24/12/2026): "we dont need to approve any phone before it send it to the dashboard they all are accepted but
   i can disable it for the users whenever i want"; locked users see only "the app needs to be updated" (see Build 23).
1. "I don't want the browser version to ever open. I want the app to have its own thing of
   everything SMACC does": fully native-feeling screens for lists, viewing, **creating** invoices,
   purchases, stock transfers, reports.
2. Options/settings, and automatic sign-in.
3. Originally: an Android version of their Chrome extension (`extension/`, "ZOD SMACC").

## State (build 3, in Releases)
- `app/src/main/assets/app/` (index.html, app.css, app.js): the app's own screens, a small vanilla-JS
  app. MainActivity serves it at `https://<smacc host>/zod-app/` via `shouldInterceptRequest`, so it is
  same-origin with SMACC and `fetch` carries the login cookies. Screens: home (today's totals), document
  lists (sales invoices, sales returns, quotations, purchases, purchase returns, stock transfers), items
  (prices, cost, stock per branch), customers, reports (period totals + daily chart), settings.
  **Read-only.** Tested only against a mock built from one recording, never on a phone or live SMACC.
- Branch `native-invoice-view-signin` (2026-11-23, built from the branch by a manual run = Release
  `build-5`; not merged into main): the app's own document screen
  (`#/doc/<si|sr|sq|pi|pr|st>/<number>`: header, item lines, discount/VAT/net, return → original invoice)
  and its own sign-in screen. Print = `ZodAndroid.printPage(path)` → PrintReport loaded in a WebView that is
  never shown → Android print. Sign-in = SMACC's Login.aspx in a hidden same-origin iframe (`txtLoginID`,
  `txtPassword`, `btnLogin` click; leaving Login.aspx = signed in; `#lbMessage` = SMACC's error; captcha /
  OTP modal → button to SMACC's own login page). "Sign in automatically" → `ZodAndroid.signedIn(u,p)`
  saves (encrypted); next time `ZodAndroid.autoFill()` hands it back only via `window.__appFill`.
  Tested on a mock (scratch, not committed) and the real Login.aspx structure; NOT on a phone, NOT a real login.
- Same branch, next commit (2026-11-23, owner: "I want to be able to create an invoice and returns and all
  other through the app" + "the Print/PDF button just shows preparing and nothing happens"):
  - **Print fix** (MainActivity `printHidden`): the old hidden WebView was never attached to a window, so
    `View.post` never ran. Now a WebView is added to the view stack behind the app's page, polled every
    second until PrintReport's `#HdivMain` has text (SMACC takes 40–60 s), or SMACC calls `window.print`
    (`ZodPrint.print`), then `PrintManager.print`. Reports back via `window.__printState('ready'|'login'|'timeout')`.
  - **Making documents** (`#/new/<si|sq|pi|st>[/<customer code>]`, `#/new/<sr|pr>[/<invoice no>]`,
    app.js "making documents" + `assets/app/form.js`). The app's screen builds a draft (localStorage
    `zodapp|draft|<kind>`); SMACC's own `<Page>.aspx` is opened in a hidden same-origin iframe
    (`zod-app-form`) and driven like a person: header boxes `$(sel).val(v).blur()` / `.change()`, each item
    through SMACC's item window (`#ItemCode` blur → `#Quantity`/`#Price`/`#DiscountAmount` → `.OkDialog`),
    returns via `#InvoiceNumber` + `#btnSearchInvoice` + quantities / `#chkAllItem`. The review shows what
    SMACC's page then holds (grid lines, totals, SMACC's messages). "Save in SMACC" clicks SMACC's own
    `.btnSaveAddUpdate`; SMACC builds and sends CollectHeader/CollectGrid/posting/SaveRec itself. The app
    only reads SaveRec's answer (`success||<no>`) and mirrors any SMACC modal as a question in the app.
    Every step up to Save was run on the live pages on 23/11/2026 for all six kinds (test forms cancelled);
    **Save itself has never been pressed from the app.** The UI was tested on the mock with a stand-in engine.
  - Why this and not hand-built save calls: the owner's rule below forbids guessing SMACC's save calls;
    here SMACC's own page makes them. The remaining risk is that SMACC's page behaves differently when
    Save is pressed from a hidden frame (a question it asks via `confirm()` is answered "no", so it would
    stop, not save). The first real save from the app should be done by the owner with Settings → "Record
    for Claude" on, then checked in SMACC.
  - SMACC refuses a return for an invoice whose ZatcaInvoiceStatus is not 1 or 3 (e.g. today's, -1) with
    "لم يتم العثور على الفاتوره"; the app explains this.
  - Lists used (exact SMACC calls): `AutoCompleteSearchCodeName` with `table` `INV_SalesmanNames`
    (subSupport ''), `INV_WarehouseNames` (subSupport '0'), `INV_SuppliersNames` (key = btoa(encodeURIComponent
    (text)) or '' for the first 20). Cash customer code '2' (نقدي).
- Same branch, build 7 (2026-11-23, owner: auto sign-in broken, stuck when logged out, customer search,
  new customer while invoicing, branch locks, transfer rights + transfer button, smoother invoice, cost +
  stock in item search, Arabic, opening stock + stock adjustment + counting tools):
  - **Signed out**: SMACC answers HTTP 500 "ConnectionString property has not been initialized" (or its
    `/Login.aspx/CheckLoggedInUserSessionStatus` says so) → `post()` treats it as signed out → sign-in screen.
  - **Rights** = the links in `#side-menu` of `/Default.aspx?type=1&showwizard=false` (DOMParser, lowercase
    page names like `stocktransferpage`; cached 4 h, `zodapp|perms`). `can(page)` hides tiles, document
    tabs, the transfer button, and `#/new/<kind>` shows "no access". Unknown = shown (SMACC still decides).
  - **Locks** = SMACC globals `_linkedWarehouseCode/Name`, `_linkedSalesmanCode/Name` and the disabled
    header boxes after "new" (`F.locks()`), learnt per kind (`zodapp|locks`) and shown as fixed rows.
  - **Customers**: CustomersPage `LoadPageListing` search fields are `Name`, `CustomerCode`, `Phone1`,
    `VATNumber` (NOT `CustomerName`, the old bug). Local index `zodapp|cidx` (500-row pages while idle,
    weekly refresh); CR numbers learnt from LoadRec (`OtherBuyerID`/`BuyerIDValue`). History = sales
    invoice/return lists searched by `CustomerName`, filtered by code. New customer = SMACC's own window
    on SalesInvoicePage (`btnCustCreate` → `#a001` new → fields `..._NewCustomerAndAccountCreationForm1_*`
    → `#a005` save → CustomersPage SaveRec answer `...<||><code>`). Dry-run live 23/11: SMACC empties the
    mobile box when the number is on another customer ("تليفون السجل موجود مسبقا"); F.newCustomer then
    stops. **Its save has never been pressed.**
  - **Cost/stock**: `SelectItemCardUnitString { 'itemCode','unitType':'1' }` → Table[0].AverageCost;
    `SelectItemCardCurrentStockInAllWarehouses { 'itemCode' }` → rows WarehouseCode, WarehouseName,
    ItemCode, CurrentQuantity (checked live 23/11). Item search passes `warehouseCode` for branch stock.
  - **Speed**: the SalesInvoicePage iframe is warmed while home is idle and kept parked; pre-started when
    the invoice screen opens; item searches cached 45 s; redraws don't steal typing.
  - **Stock count** (`#/inv`, `#/inv/c/<id>`, `#/inv/d/<id>`; counts in localStorage `zodapp|count|<id>`),
    CSV export via `ZodAndroid.saveFile` (Downloads + share), camera scan via `ZodAndroid.scan` (Google
    code scanner, no camera permission) → `window.__scanned(code)`.
  - **Stock adjustment** (`#/new/sa/<count id>`, StockAdjustmentPage): header `cpBulk_cpForm_WarehouseCode`
    (blur) / `WarehouseName` / `ReferenceNumber`, add `#cpBulk_cpForm_btnAddNew`, item window
    `#ItemCode` blur → `PhysicalQty1` 0 + `PhysicalQty2` counted → SMACC fills `AdjustedQuantity`,
    `Price` (avg cost), `Amount`. Dry-run live 23/11 (filled, read, cancelled). Items whose difference is 0
    now are skipped. Save answer format unknown: save is "loose" and the app finds the new document by
    its ReferenceNumber in `LoadPageListing`. **Never saved from the app.**
  - **Opening stock** (`#/new/os`, ItemCardOpeningStockPage, a plain page): `txtWarehouseCode` blur,
    `ddlSearchType`=itemcode, `txtOpenSearch`, `btnOpenSearch`, pick in `ddlOpenSearch`; units
    `ListViewDropdown_txtUnitQuantity_<i>` / `txtUnitFraction_<i>`; cost `lbBaseUnitAverageCostPrice`
    (0 when the item has no opening cost; the app offers the average cost); save `btnSaveForm`, then the
    item is loaded again to compare. Load dry-run live 23/11. **Never saved from the app.**
  - Tested: mock server + stand-in engine for every screen (scratch, not committed); live read-only/dry
    checks above.
- Build 8 (2026-11-23, first test on the owner's phone, a OnePlus 8 / Android 13, over USB with adb + the
  WebView's DevTools socket `webview_devtools_remote_<pid>`, `adb forward tcp:9229`):
  - **Crash fixed**: `onSaveInstanceState` used `WebView.saveState` (the whole history, ~1.1 MB) →
    TransactionTooLargeException → Android killed the app whenever it went behind another screen (seen when
    the barcode scanner opened; also hits after switching apps). Now only the URL is kept (`zod_url`).
  - **CR numbers**: SMACC's customer list has CCRNumber for ~4 of 14,497 customers. A background reader
    (`crStep`) reads `CustomersPage LoadRec` for customers with a VAT number while the app is idle (one every
    0.4 s; on the phone 27 of the first 38 cards had a CR), keeping `[OtherBuyerID, BuyerIDValue]` in `zodapp|cbm` (`['','']` = read, none).
  - Branch and salesperson lists kept on the phone (`zodapp|list|<table>`), refreshed behind: the invoice
    screen drew in 0.7 s on a cold start, waiting for them.
  - Measured on the phone: customer search by name / mobile / VAT / code 0.1–0.25 s; item search 0.6 s,
    cost for the first 15 within 3 s; invoice screen 0.05 s when warm.
- Build 10 (2026-11-23, owner: "our items don't have barcodes; we want to scan and add them to the item while
  we do the count; we will choose the products by searching by name"):
  - SMACC's item card: each unit row has a unit code (`.ItemUnitCode`, required, = the item code by default) and
    a barcode button `.AddViewBarCode` (units tab, edit mode) that opens `#BarCodeModal` "إضافة باركود": a list of
    extra barcodes (`#btnAddBarCodesExtended` adds a line, input `.AllowForwardSlashChar` maxlength 40,
    onblur `CheckItemCardCodeIsExists` = client-only check within this item; `#btnOkDialog` "تم" writes
    `data-itemcardbarcodedetails` = JSON [{ItemCode, ItemCardCode, UnitType}] on the row; the item's Save sends
    it). Read: `ItemCardMasterPage.aspx/GetItemCardCodesExtendedByItemCode` `{ 'itemCode' : 'X'}` → '' or that
    JSON. Some items already have one (020003 → 6285002010583).
  - `AutoCompleteSmartCodeNameSearch` finds an item by an extra barcode (name comes back with " - <unit>");
    `isExact 'True'` returns only an exact item code or barcode (checked live). So a linked barcode works on
    every phone and in SMACC's own invoice screen.
  - App: count screen — scan an unknown barcode (camera, or 8–14 digits from a reader) → "pick the item by name"
    → the item's window opens with the barcode filled; or open an item by name and scan into "باركود الصنف".
    Checks before queueing: valid (letters/digits, no spaces — SMACC's own box took a space when set by
    script), not the item code, not on another item (exact search), not queued for another item. Queue
    `zodapp|bcq` on the phone; `bcRun` puts one at a time into SMACC with `form.js icAddBarcode` (open item via
    `ddlOpenSearch`, `.btnUpdate1`, units tab, barcode button, إضافة باركود, type, تم, SMACC's Save), then reads
    the barcodes back (ok only if SMACC has it). Only for logins with the item card page.
  - Dry-run live 23/11 (Chrome, form.js loaded into a SMACC tab): items 020004 and 020003, every step up to Save,
    then cancelled; server unchanged, 0 SaveRec. **The item Save has never been pressed from the app.** UI tested
    on the mock (link, conflicts, failure, retry).
- Build 11 (2026-11-23, owner: "how do I add a barcode of a product in front of me when we don't do the
  counting?"): the same barcode box (`barcodeBox`) in the Items screen's item window (`itemSheet`), and an unknown
  scanned barcode there waits for the next item picked ("ربط" links it; no quantity involved). Links made there
  have `cnt: ''`; the Items screen shows links waiting / not saved / saved in the last 12 h.
- Build 12 (2026-12-01, owner: "the app lags and doesn't work sometimes … just clicking or scrolling makes it
  lag; there is no print option for quotations; also add a share button to share the PDF instantly"):
  - **Request line** (`queue`/`pump` in app.js): still one SMACC call at a time, but calls the user waits for go
    first; background calls (`post(..., bg=true)`: customer copy pages + tail, CR reader LoadRec, list costs,
    `codeList` refresh behind a kept copy, keep-alive ping, permissions read) only when nothing else waits. Before,
    one FIFO `chain`: a tap could wait behind several background calls.
  - Background work starts after 6 s without a touch (was 2.5 s); CR reader one card per 0.4 s only after 30 s
    untouched, else 1.5 s; customer list pages of 200 (was 500) for a new run.
  - Customer copy (`zodapp|cidx`, ~1 MB): written at most every few seconds and only while the screen is not
    touched (`cxFlush`; at once when the app goes behind), read into rows in small steps between frames
    (`cxWarm` with requestIdleCallback; `cxLoad` finishes at once only if a search needs it first). Before, every
    opened customer rewrote the whole copy, and the first load did ~14,500 rows in one go. Mock with 15,000
    rows: no task over 50 ms.
  - Print page (MainActivity `printHidden`): removed when Android's print screen closes (`PdfWriter.Finishing`)
    or the PDF is written; it used to stay drawn behind the app until the next print.
  - CSS: `touch-action: manipulation`, `content-visibility: auto` on list rows, `overscroll-behavior: contain`.
  - **Quotation print**: SMACC's SalesQuotationPage sets `printPath: 'PrintReport.aspx', printPageID: '403001'`;
    TTB.js opens `PrintReport.aspx?page_id=<id>&record_number=` + `btoa(encodeURIComponent(primary key))` (no
    date filter for quotations; read 01/12/2026). The app now builds every print address that way.
  - **Share PDF** (`ZodAndroid.sharePdf(path, name)`): same hidden print page, then `android/print/PdfWriter.java`
    writes the WebView's PrintDocumentAdapter straight to `cache/pdf/<name>.pdf` (A4; the class is in package
    android.print because the callbacks' constructors are not public) and opens the share list through a
    FileProvider (`<package>.files`, `res/xml/shared_files.xml`). If the phone refuses, Android's print screen
    opens instead (`__printState('pdfprint')`). A PDF made in the last 3 minutes is shared again at once; files
    older than 2 days are deleted.
  - Not measured on the phone yet (it was not connected); the hidden sales-invoice page kept ready
    (`warmSi`) runs on the same thread as the app's screen and is the next suspect if it still lags
    (Settings → "Keep the invoice page ready" turns it off).
- Build 13 (2026-12-01, owner: "I can choose quantity over the quantity we have … put a limit … for sellers only;
  also do quote to invoice; also show us how much profit we make … the amount before VAT and after cost is our profit"):
  - **Seller stock limit** (sales invoice only): `capQty()` = SMACC holds this login to one salesperson or one branch
    (`LOCKS.si.smOff || whOff`, learnt from SMACC's invoice page). Then: the line's + stops at the branch stock, an
    item with no stock (or no more) is not added ("لا يكفي المخزون"), a typed quantity above it is refused, "Review
    and save" stops, and the review blocks Save if SMACC's own item window (`InHandQuantity`) shows less. Other
    logins (the owner) still see the red stock mark and may go over. If the owner's own login is held to a branch,
    it is limited too (not checked on the real logins).
  - **Profit** = price × quantity − discount − average cost × quantity (cost from `SelectItemCardUnitString`, base
    unit; cost 0 = unknown, not counted). Shown per line, live in the line window, in the draft's totals, and in the
    review on SMACC's own figures (net − VAT − Σ cost × SMACC's quantity). Sales invoice and quotation only; hidden
    with Settings → Show cost (sellers see it too unless that is off on their phone).
  - **Quotation → invoice**: button on an opened quotation. Builds the `si` draft (customer, branch, salesperson by
    code or by name from SMACC's lists, invoice type, notes "عرض سعر رقم <no>", lines with the quotation's quantity,
    Price and DiscountAmount; asks before replacing an unsaved invoice draft) → the normal review and SMACC's Save.
    **Not linked to the quotation inside SMACC** (SMACC's own "from quotation" step was never recorded). Invoice
    lines take SMACC's usual unit: the review warns when the quotation's UnitName differs. Real quotation header
    field names (WarehouseCode/SalesmanCode/CustomerCode) not seen on live data; name matching is the fallback.
  - Tested on the mock only (seller and owner, limit, refusal, review block, unit warning, profit, replace question).
- Build 14 (2026-12-01, owner: "i want to quickly link product image to product cards … both pcfolder and when we
  get a new product and add the image instantly"): **item pictures**.
  - SMACC's item card has one picture. Its file box `.FileUpload1` (under `.itemImage`) refuses over 100 KB, asks a
    "make it smaller" question at 10–100 KB, takes ≤ 10,000 bytes at once (2 s progress bar holding the buttons).
    Save sends it (`saveImage` → `/UploadHttpHandler.ashx`) with the item; `CommonWebService.asmx/GetItemImageInfo
    {'itemCode'}` gives it back as a JSON-encoded base64 JPEG (`d` null = none).
  - form.js: `ZodForm.shrinkImage(blob, 10000)` (canvas JPEG, long side 480→120, quality 0.82→0.42, white
    background, photo orientation) and `F.icImage` / `F.icSetImage(code, blob, {onAsk, dry})` on the `ic` page:
    open the item, `.btnUpdate1`, the file into `.FileUpload1` through DataTransfer + change, wait for the preview
    and an enabled Save, SMACC's own Save, then GetItemImageInfo again (new ≠ old = saved; same/unreadable =
    unsure). Run on SMACC 01/12/2026 with `dry` (item 020004, 567 KB → 8.9 KB, Save ready, then Cancel, no SaveRec).
    **Save itself has never been pressed** from the app or the add-on.
  - app.js: Items & prices → the item's window shows its picture (`itemPic`, kept 10 min) and, with item card rights
    (`canLink()`), "📷 تصوير" (`<input accept=image/* capture=environment>`) and "🖼 من المعرض". The shrunk picture
    goes into `IMQ` (localStorage `zodapp|imq`, 40 rows, the picture data dropped once saved) and `bcRun` runs it
    after any waiting barcode link (same hidden page, one at a time). Status pill, retry / remove in the window.
  - MainActivity: `onShowFileChooser` with capture + image → `ActivityResultContracts.TakePicture` into
    `cache/photo` (FileProvider path added; old photos deleted on the next one); otherwise the usual picker. No CAMERA
    permission (the camera app takes the photo). Not run on a phone yet.
  - The PC add-on 3.4.0 has the same form.js plus pics.js (folder of pictures named by item code or barcode,
    auto-shrink of any picture put in the box, paste and drop). The repo's `extension/` copy is still 3.3.17.
  - Tested on the mock (big photo → 9 KB, queue, saved, failure + retry, read back after reload).
- Build 15 (2026-12-10, owner, the day before a stock count: "several phones … each phone separate and separate
  login accounts … each can do its own adjustment … we need to know who did it"): **who counted**.
  - New count asks "العادّ" (required, the last name typed is kept in `zodapp|counter`) and keeps it with the SMACC
    login (`c.by`, `c.user`; `cntWho(c)` falls back to "login N" for older counts). Shown on the counts list, the
    count screen, the differences, the send screen and the adjustment review.
  - The adjustment's reference starts with the name: `<name> - <count name>[ n]`, cut at 30 (maxlength 30). It
    also keeps two phones' adjustments with the same count name apart (`findAdj` finds the saved one by reference).
    SMACC itself records the login that saved it: `EnteredBy` in its list, now shown first on the adjustments list.
  - Excel (CSV): first row adds "العادّ: …" and "دخول SMACC: …"; file name has the name; item codes written as
    `="020004"` so Excel keeps leading zeros.
  - "How to count" says: one phone per item (an adjustment SETS the item's quantity, so a second phone's
    adjustment of the same item replaces the first; nothing adds counts from several phones).
  - Tested on a stand-in server (scratch, not committed): name required, saved, shown everywhere, CSV, reference.
  - **Blind counting, always** (owner: "when we count i dont want the staff to have an option to see the current
    stock its a blind counting"): no blind switch; `cntLoad` sets `c.blind = true` on every count (old ones too).
    In a count: no SMACC quantity, difference or value anywhere. `screenDiff` → `screenFinish` (counted items,
    total, export, send all unsent items, delete); CSV = code, item, counted, sent; send screen without value;
    review = `showBlindReview` (counted quantities only, matching and changed items listed alike; items whose
    SMACC quantity changed since counting named without numbers; all-matching → "إنهاء" marks them sent with no
    adjustment). `sys`/`cost` are still read in the background (for the "changed since counting" check).
  - `countOpen()`: while this phone has a count with unsent items (touched in the last 3 days), no app screen
    shows stock: `itemRow`, the item window's stock per branch, invoice lines (only "more than the stock"),
    the quantity label, `noStockMsg`, and the transfer-from-invoice helper is off. SMACC's own web pages are
    outside the app (SMACC user rights).
  - Tested on the stand-in with a fake SMACC adjustment page (scratch `fake-sa.js`): stock before/during/after,
    finish, CSV, send, blind review, save marks sent, all-matching path.
- Build 16 (2026-12-10, owner: "they shouldnt be able to delete the counting also it lags someitmes make sure its
  smooth when counting / also while counting we want to add barcodes to the items we count to smacc so we finish
  barcoding all the products and we can skip that too it wont be mandatory"):
  - No deleting a count: the finish screen's delete is gone (also in the old `screenDiff`); only a count with
    nothing in it can be deleted (else it would hide stock on that phone for 3 days). One item counted by mistake
    can still be removed in its window while it is not sent (`!x.sentNo`).
  - Smooth counting: scans go through a queue (`scanIn` → `nextScan` → `exactFind`), in order; before, a scan
    made while the previous one was still being searched replaced it (`run` counter) and the first was lost.
    `HIT` memo (code/barcode → item, per app run) + items already in the count: repeat scans need no SMACC call.
    No SMACC call per counted item any more: `factsLater` reads SMACC's quantity (for the "changed since
    counting" note) one item at a time, background queue, after 2.5 s without a scan; no cost in a blind count.
    `idle()` is false on the count screens (`counting()`: `#/inv…`, `#/new/sa`): no customer copy, CR cards or
    invoice page warm-up there. `bcRun` waits for 4 s without a touch/key while counting. The barcode list in
    the item window is a background call. Searches in a count use no branch (no stock asked for).
    After a camera scan the keyboard is not brought back (`c.cam`, `focusBack`); a barcode reader's scan typed
    into the quantity box (8+ digits) is refused. Quick mode (+1) is for scans only; a name pick opens the window.
  - Barcodes while counting (optional): the item window's barcode box says "(اختياري)" and, for an item with
    no barcode in SMACC, asks for one. Count items keep `bc` (0 none, 1 has one, 2 linked from this phone):
    "بلا باركود" pill in the count list and the finish screen, and a count of them there.
  - Tested on the stand-in (search answers delayed 0.8 s, call log at `__log`, fake camera `__nextScan`):
    3 fast scans all counted, repeat scans with no call, quantities read only in a pause, no-barcode prompt and
    pill, barcode-in-quantity refused, sent item not removable, no delete except an empty count, keyboard down
    after a camera scan, barcode link held during 6 s of scanning and started 4 s after the last.
- Build 17 (2026-12-10, owner: "will the excel report show what barcodes were added and if the item already has a
  barcode will i get a warning if its already added / also if we have not find an item can we quickly add it also it
  gonna be reported in the app that it got added while counting"; for new items the owner chose "Record for the
  office" over creating item cards in SMACC from the phone, which has no recording and would need code, group, unit,
  prices and VAT group):
  - (until build 18) Second barcode: `barcodeBox` `box.ok(v)`: an item with a barcode (SMACC's, or linked from this phone) gets a
    warning naming it; the same barcode/Save tapped again within 15 s adds it as a second one. Same barcode on the
    item = "already", another item's barcode = refused (as before).
  - Items not in SMACC: `c.news` [{id, name, bc, counted, pic (JPEG ≤ 15 KB via ZodForm.shrinkImage), t, by, code,
    codeName, at}]. Recorded from "+ صنف غير موجود في SMACC" (takes a just-scanned unknown barcode), the button
    under an unknown barcode, or under "No item with this code or name" (`newItemSheet`). A barcode SMACC has is
    refused with "Count this item"; a barcode recorded already opens that entry (quick mode: +1). Quantity must be
    > 0; an entry can be removed while it is not in SMACC. Never created in SMACC from the phone.
  - The office creates the item in SMACC on the PC with that barcode; the finish screen's "ابحث عنها في SMACC"
    (`newsFind`, exact search by barcode) or picking the item by hand in the entry's window (two taps) runs
    `newsMatch`: the quantity becomes a count line with `nw: 1` ("أُضيف أثناء الجرد"), sent with the next adjustment.
    The send screen says how many recorded items are not in that adjustment. They do not keep stock hidden.
  - Excel (blind): columns + Barcode (none / has one / added), Barcode added while counting ("bc (saved)" from the
    barcode queue for this count), Note (added while counting); top row counts; then a section of the recorded
    items (barcode as ="…", name, counted, recorded at, photo in the app, status).
  - Tested on the stand-in (`__additem` adds an item to it mid-test): warning then second tap, unknown barcode →
    recorded with the barcode, scanned again → its window, name not found → recorded with the name, SMACC barcode
    refused → "Count this item", gallery photo 22 KB → 4 KB + thumbnail, 0 refused, office creates → found by
    barcode, no-barcode one picked by hand, Excel columns/section, send screen note, Items screen stock still hidden.
- Build 18 / iPhone 1.0.1 (2026-12-15, owner: "i dont want any minuses on smacc", "make sure we prevent this in 2027"):
  **no minus stock**. `assets/app/stock.js` = the PC add-on's stock.js as `window.ZOD_STOCK` (made by `tools/build_stock.py`; never
  edit it here). form.js runs it inside the hidden SMACC page (`patch()`, a script element; `w.__zodNoMinusHost.say` -> `F.minus`);
  F.save reads the items' stock ahead (`ahead()`, at most 5 s), presses Save, and returns `{ok:false, minus}` when SMACC was stopped
  at CollectGrid (nothing sent); app.js `minusMsg` words it (no numbers while a count is open, nor for adjustments). build_bundle.py also
  runs it on SMACC's own pages in the Android app. Not covered: opening stock screen.
  Dry run on live SMACC 15/12 (transfer form, save steps answered in the page): stopped when the stock was gone, all four steps reached
  when it was there. **Not on a phone yet; real Save not pressed.**
- Still opening SMACC's own web screen: editing a saved document, and the login page only for an SMS
  code / picture code.
- `extension/` + `android-js/` + `tools/build_bundle.py`: the Chrome extension bundled into
  `assets/zod_bundle.js`, injected at document start on SMACC pages (not on `/zod-app/`).
- Auto sign-in: `android-js/android.js` (login-page capture/fill) + MainActivity (EncryptedSharedPreferences).
  Generic (finds the visible password box); **untested**, the login page's structure has not been seen.
- Recorder: Settings → "Record for Claude" logs every XHR/fetch on SMACC pages (not login pages) to
  Downloads as `smacc-recording-<time>.txt` (JSON lines: url, body, status, res cut at 30,000 chars).
- Build 18, stock count part (2026-12-17, the evening before counting فرع البلدية; owner chose "1,3,4" of four proposals,
  after the problems of the فرع الإنارة count):
  - **"لم يُعدّ بعد" / Not counted yet** (`#/inv/l/<id>`, `screenLeft`, button on the count screen, number on the finish
    screen): the branch's items with stock not counted on this phone, names only (blind). Read once per count in the
    background, in pauses of the scanning (`expRead`, `expAuto`), kept in `zodapp|exp|<id>` as
    `{ t, cats, items: [[code, name, section]], al }` with no quantities. Source: `ItemCardMasterPage.aspx/
    GetItemsByParentCode { 'parentCode' : '' | 'NN', 'pageType' : '1', 'warehouseCode' }` ('' = the sections, SubItemSupport
    true; 41 calls, ~6 MB, 12 s on the PC for 5,231 items). If that call is refused (a login without the item card page),
    the same list comes from `AutoCompleteSmartCodeNameSearch` with 5-digit code prefixes (100 rows at most per answer;
    ~720 short calls, 140 s on the PC). Both read on the live SMACC 17/12/2026 (read only).
  - 21 items have a barcode as their unit code (`ItemUnitCode` ≠ `ItemCode`): the item search returns that barcode as the
    code. `al` maps it back (`realCode`), so a scanned item is its item in the count, the list and the file.
  - Sections are chosen per count (`c.cats`); "غير موجود" on a row tapped twice = counted 0 (`z: 1`); 0 typed in the item
    window is asked again too, so 0 always means "looked for, not there".
  - **Counts go to the office, not into SMACC**: `SEND_ADJ = false` switches off "send as a stock adjustment" (screens
    kept; `#/new/sa/<id>` goes to the finish screen; `factsLater` off). "Finish and send to the office" saves + shares the
    CSV and closes the count (`c.done`): then stock shows again on the phone (`countOpen`), nothing can be changed, and
    "متابعة العدّ" opens it again (`c.re`, said in the file; `sq` = quantity in the first file, changes after it are noted).
  - CSV: per item the time first counted (`t0`) and last changed (`t`), notes (looked for / cartons / large number
    confirmed / changed after the first file), then the items with stock not counted (no quantities).
  - **Large number**: 200 or more typed (`BIG`, the same for every item so it says nothing about SMACC's quantity) → "pieces
    or cartons?"; cartons asks pieces per carton, saves pieces and keeps "10 × 100" in `box`.
  - Logins held to one branch / without stock rights (owner's question the same evening): a count needs no stock right
    any more; their own branch is preselected and another one can be chosen after a warning (before: fixed). Never tried with
    a real employee login: if SMACC gives them no branch list at all, counting works and only the list shows an error.
  - Not asked for / not built: a second count of suspicious items (proposal 2); joining counts of several phones.
  - Tested on a stand-in (1,200 items; refused tree call; one failing call; barcode-coded item; scanning during the read).
- Build 19 / iPhone 1.0.2 (2026-12-18, owner the evening before counting فرع البلدية: "can it include the images of the items that were
  counted but not found on smacc", "we just need the barcode added once scanned in the background no need to click link"):
  - **Barcodes are linked by the scan itself** (`bcLink` queues at once, no check first, no button, no second tap for a second barcode;
    the build 17 `box.ok` warning is gone). Unknown barcode → item picked by name: linked too, 3 s with an undo (`linkTop`, `hold`).
    Why it "sometimes did not link": `bcRun` waited for 4 s without a touch while counting, with no limit, so somebody counting
    without a pause never got one saved. Now: a 1 s pause, at most 5 s, then it goes; SMACC's item card page is opened when the
    count opens (`bcWarm`) and kept for the count; waiting links go on by themselves on every screen (8 s timer, app coming back,
    app restarted); a failed one is tried again after 4, 20, 60 s (SMACC is read first, so never twice).
  - **SMACC takes a barcode on one item only** ("باركود يجب أن تكون فريدة": `UniqueValue` on INV_ItemCardCodesExtended; dry run on the live page
    17/12/2026: 020003's barcode refused on 020004). The owner wanted it on both: not possible, so `st: 'dup'` keeps both items
    (`oc`, `on`), the count goes on, scanning it again asks which of the two (`bcTwo`), and the file lists it first.
  - Logins that may not change items: no item card right (`canLink`) or no تحديث button on it (`noEdit`, remembered 12 h) → `st: 'office'`:
    noted in the file only. The barcode box shows in every count now, for every login.
  - **Real .xlsx with pictures** (`xlsxOf`, no library: stored zip + XML; `cntFile` replaces the CSV): sheets ملخص, المعدود, غير موجود في SMACC
    (photo in the row), الباركود (on two items first, then for the office, then saved), لم يُعدّ. Codes are text, times are real dates, right-to-left.
    New native call `ZodAndroid.saveFile64(name, mime, base64)` (Android + iPhone shell).
  - A photo still being made small when "save" is tapped is waited for (it was lost before).
  - Tested on the stand-in (non-stop touching, undo, on another item, refused edit, failing calls, restart while saving) and the file in
    real Excel; SMACC's search answers for a free / taken / unit-code barcode read live. Not run on a phone; SMACC's Save not pressed by us.
- Build 20 / iPhone 1.0.3 (2026-12-18, owner: "the app been struggling a little when i put 100 items or something … i dont want the app
  to lag while counting"). Measured with headless Chrome at 6x slower CPU on the stand-in, and read-only / dry on live SMACC:
  - **Photos of items not in SMACC are kept apart** (IndexedDB `zodapp`/`pics`, key "count|item", `n.ph`): inside the count's record every
    save wrote them all again (50-100 photos: 0.4-1.7 s standstill per save; about 200 filled localStorage). `npMove` takes them out
    once the database has them (also for older counts); no database = they stay in the record. `cntFile` is a Promise now.
  - `drawList` uses lines again (`lineOf`, `lay`), shows 40 items and 12 not-in-SMACC items until asked: 1,100 items + 100 photos = 0.06 s.
  - **SMACC's questions answered ahead** (form.js `ahead`, `ahHook`, `icAsk`): SMACC's item card page runs in the app's thread and held it for
    ~11 waiting calls per barcode. The same calls (same address and body) are asked first without holding, each answer used once
    within 30 s; unknown calls go to the server as before; SaveRec is never touched. Live: 1.75 s -> 0.17 s per barcode, page
    opening 2.1 s -> 0.6 s. SMACC's Save itself (one waiting call) still holds; it waits for a pause in the touches (`calm`, at most 10 s).
  - Live dry run with a touch every 0.4 s: three barcodes went through, worst hold 0.2 s. Not measured: a real phone, the real save.

- Build 21 / iPhone 1.0.4 (2026-12-24, owner the day before counting فرع مدينة البناء: "connect the app to vercel"): **counts go to the
  office by themselves** through the owner's ZOD hub (`https://zod-hub.vercel.app/api/hub`, source in the session folder `zod-hub/`).
  - The phone makes its own id + secret (`zodapp|hub`; the hub keeps only the secret's SHA-256), asks to join (`reg`, kind phone, model
    from the user agent, counter name, SMACC login, app version) and waits; the owner approves it in the add-on's control page (3.14.1).
    Pending: `sync` every 3 min; approved: `sync` every 6 h (+ a report of version/login once a day); blocked: nothing is sent.
  - Each count is written over as one file (`cntput`): at once when it starts / is finished / is opened again (`ix`, the office list
    changes), and every 10 min while it changes (`HUB_PUSH`; kept low for the free plan's 2,000 Blob writes a month). Blind: code, name, counted, first/last time, the Excel note
    (`cntNote`), items not in SMACC without photos, barcodes scanned; never SMACC's quantity or cost. Counts touched in the last
    14 days, so counts made before build 21 reach the office once.
  - Calls are cross-origin (page on *.smacc.com → vercel.app): the hub answers CORS only for `https://*.smacc.com`. The phone's
    join value (`HUB_JOIN`) is public in this repo on purpose: it opens only hello/reg/sync/cntput, and nothing is accepted from a
    phone the owner did not approve. A pending phone never calls `cntput` (a 403 counts against the shop's IP at the hub).
  - Screens: an «المكتب» line on the count, finish and sent screens; Settings → «المكتب» (state, the phone's id start, "connect now").
    The Excel file is unchanged and still the way to finish a count.
  - Free plan: one Blob write per send (two at start/finish); watch the 2,000 writes a month.
  - Tested on the stand-in with the hub's own code on a fake Blob store (join, wait, approve, send, wait 5 min, finish, block) and
    the build 20 counting test again; the live hub answered CORS and the phone calls 24/12. **Not on a real phone yet.**

- Build 22 / iPhone 1.0.5 (2026-12-24, owner: "i dont want this app to be free i want to set how many days they can use this app i can
  see who use it device name ip address and get the tracking"; then "we need full control over our app … what each user has"):
  **the app locks itself** when the hub says so, and the owner can close parts of the app per phone. Released 24/12/2026 (owner away,
  gave full approval; the GitHub Actions build is started by the parent session).
  - The owner manages phones on the web page `https://zod-hub.vercel.app/admin` (own password, set through a one-time link from the
    add-on's control page «🌐 رابط صفحة الإدارة»; source `zod-hub/admin.*`) or in the add-on's control page: approve with days
    (7/30/90/180/365/no end), +30 days / +3 months / +1 year, a last day, stop/start, "send counts to the office" on/off, name and
    note, history (IP, approximate city from Vercel's headers, SMACC login, app version, counts started/finished).
  - **Approval switch** (`ap`, the dashboard's general settings; every `sync` answer carries it, kept in `zodapp|hub` as `h.ap`; a hub
    without it = false). Owner's default **off**: a phone not approved yet works as in build 21 (open, its counts wait for approval).
    On: a phone not approved (pending / not registered) is locked until approved. Stopped and past its end date always lock. Until the
    first answer with the switch (a new phone, or a phone from build 21) the app shows "checking" and asks at once; off = it opens.
    The 7-day "connect" lock is for approved phones only (a pending phone is locked anyway when the switch is on).
  - **Parts per phone** (`f` in every `sync` answer, pending too; `h.f` = only the parts turned off, e.g. `{ cost: false, inv: false }`;
    keys fixed in the hub and the dashboard): si فواتير المبيعات, sr مرتجعات المبيعات, sq عروض الأسعار, pi فواتير المشتريات, pr مرتجعات
    المشتريات, st تحويلات المخزون, inv الجرد, adj التسويات وأول المدة, items الأصناف والأسعار, cost التكلفة والربح, cust العملاء, rep
    التقارير, pic صور الأصناف, bc ربط الباركود. In app.js: `feat(k)`, `featOff()` (parsed again only when `zodapp|hub` changed), `can(page)`
    = the part (`PAGE_F`: SMACC pages → keys) and then SMACC's rights; `routeOk(route)` in `render()`: a closed screen (also a link to it,
    e.g. `#/new/si`, `#/inv/c/<id>`, `#/doc/si/<no>`) goes home with «أغلق المدير هذا القسم على هذا الجوال»; `lockCheck()` redraws when
    the parts change (closed screen → home, home/settings drawn again, tabs redrawn). Hidden: home tiles, bottom tabs (items,
    customers; the documents tab goes to the first list allowed), "new invoice for this customer", "make a return", quotation →
    invoice (needs sq and si), cost and profit everywhere (`costOk()` = Settings "Show cost" and the part; the setting is hidden when
    cost is closed), the item card's cost, picture buttons (`picBox`), barcode box and linking from a scan (`barcodeBox`, `linkTop`,
    unknown scans in the items and count screens). Settings → «المكتب» says which parts are closed.
  - `lockOf()` (app.js, hub section): '' = open; else check / none / pending / blocked / expired / stale. `render()` and `showLogin()`
    show `showLock()` first (body.login, so no background SMACC work). The phone's number on the lock screen = the first 6 of its hub id
    (the admin page shows the same «رقم»). Data on the phone is kept.
  - Clock: `zodapp|hub` keeps `off` (hub time − phone time at the last answer), `hl` (time seen, never goes back, grows with
    `performance.now()` while the app runs: `hubClock`), `seenH` (hub time of the last good answer), `ok5` (last 5xx answer = hub there but
    its storage failing: counts as reached), `exp` (0 = no end), `cnt`. Expiry uses `hubNow = max(Date.now() + off, hl)`, so a phone
    set to a wrong time or set back while offline stays locked; online, the hub's clock decides.
  - Checks: when the app opens while locked (at once), pending every 2 min on the lock screen, blocked 30 min, otherwise 10 min;
    approved every 3 h while used and on open if over 1 h; "Check now" on the lock screen and "Connect now" in Settings force one.
    The hub must be reached once in 7 days (`LOCK_STALE`). A phone approved with build 21 (no `seenH`) gets a week from the first start.
  - `cnt === false` (owner unticked "send counts"): no `cntput` from the phone, no office line on count screens; the hub also refuses
    (409 `nocnt`, also for build 21 phones). For phones of people outside the company: their counts never reach the owner.
  - 3 days or less left: a toast once per 12 h; Settings shows «الاشتراك: حتى … (باقي …)».
  - Not locked: SMACC's own web pages (SMACC's logins). The repo is public, so a developer could remove the lock; it is for honest users.
  - Tested on the stand-in with the hub's real code (`b23/lock.js` in the session scratchpad, 38 checks, 24/12: the 23 below plus: new
    phone locked until the hub answers, switch off → waiting phone open with 16 tiles, switch on → locks at its next check, stopped
    phone locked with the switch off, a build 21 waiting phone checks first and then opens; parts: count closed while its screen is
    open → home + message, no count tile, `#/inv` → home, no cost in the item window, Settings line and no "Show cost", opened again →
    tile and cost back without a reload, sales invoices + customers + items closed → no tiles or tabs, `#/new/si` → home, pictures +
    barcodes closed → no photo buttons or barcode box). The build 21 count flow (`b23/f21/flow.js`) ran on the build 22 app: join,
    open while waiting, approve, count sent, finish, blocked. Earlier (`b22/lock.js`, 23 checks: new phone locked → pending →
    approved for 2 days opens by itself + warning, Settings line, no counts when off + hub 409, blocked/unblocked, offline with the clock
    +3 days and then −10 days stays locked, online with a wrong clock opens, expired at the hub shows the date, +30 days, no end date +
    8 days without the hub = stale, a 5xx hub answer keeps it open, build 21 → 22 never locked, removed → asks again, English).
    **Not on a real phone yet**, not against the deployed hub (the parent deploys it), and the dashboard page that sets `ap` / `f` was
    not used by this test (the hub's `wcfg` / `set` ops were called directly). Not covered by the parts: SMACC's own web pages, and a
    screen of a closed part already open stays until the next talk with the hub (every 3 h while used, at once on "Connect now").
    The owner's own phone locks too when the switch is on, until approved (give it «بدون حد»).

## Build 23 / iPhone 1.0.6 (2026-12-24): phones accepted by themselves, every lock reads "the app needs to be updated"
Owner 24/12/2026: "we dont need to approve any phone before it send it to the dashboard they all are accepted but i can disable
it for the users whenever i want" and "when users get locked out they wont get a message like ask the admin to give access it
will just the app need to be updated".
- Hub (zod-hub, not this repo): with the approval switch `ap` off (the default) `reg` accepts a phone at once (no end date,
  sends counts, new-phone parts `pf`, marked `auto`); a request left from when the switch was on is accepted at its next
  `reg`/`sync`. `auto` phones take, from other phones with the same SMACC login, a stop, an end date (when all have one),
  "no counts" and closed parts: at `reg` if `user` is known, else at the first report (`rep.user`). The owner changing the
  phone clears `auto`. Computers still wait for approval. Full device list (120) → the phone waits like before.
  Build 22 phones get the same hub behaviour (reg answers "ok"); only the words below need build 23.
- App: `showLock` gives pending / blocked / expired the same text «يجب تحديث التطبيق» + «اضغط «تحديث» للمتابعة.» and the
  button «تحديث» (it asks the hub again, like the old "Check now"); check / none / stale speak of "updates"; the number box
  is «رقم الجهاز». No end-date line in Settings, no "3 days left, contact the manager" toast, no manager words in the
  office card or the count lines. A `reg` answered "ok" sets `chk = 0`, so the full answer (end date, counts, parts) comes
  the next minute. Kept: «أغلق المدير هذا القسم» when the owner closes a part (not a lock).
- Tested 24/12 (session scratchpad): hub t1 23, t2 44, t3 81 (old flows with the switch on), t4 41 (auto accept, stopped
  user reinstalling signed in / signed in later, end date / no counts / parts carried, switch on/off, computers wait, join
  limit, full list); dashboard page 30; app on the stand-in with the hub's real code `b23/lock23.js` 45 (new phone accepted
  and its count sent at once, full answer follows, waiting / stopped / ended / stale / English lock screens with no
  manager, approval or subscription word, reinstall of a stopped user locked at once and the owner's log says why).
  **Not on a real phone yet.**

## Build 24 / iPhone 1.0.7 (2026-12-26): new reader, safer barcodes, names, side menu, customer fill from ZATCA / the map
**RELEASED 26/12/2026** (owner: "Release both"): build24 fast-forwarded into `native-invoice-view-signin` (c01c2dd), GitHub run 27
with publish → release `build-27` = latest (versionCode 27, "1.0.27": the build number is GitHub's run counter, runs 24-26 were test
compiles); iPhone 1.0.7 went out with the same push. The hub + dashboard tools went live first (Vercel production
dpl_4kwPo6XvaDDCzfyuf8mssPGT9Huw; rollback dpl_6nxptaMWJ1VbWNs8RDwQsn5keuMF). For the dashboard's «أقل إصدار» use 27, not 24.
Owner 25/12/2026: "IT DOESNT SCAN PROPERLY ITS TOO QUICK AND SOMETIME I HAVE TO SCAN TWICE ... CAUSE IT CHOOSE WRONG NUMBERS",
"UPDATE THE UI ... EASY TO ACCESS OTHER STUFF LIKE A SIDESWIPE", "EDIT NAMES AND DELETE WRONG BARCODES THROUGH THE APP"; then
"That will drain the battery if the camera is always on so make that as an option to toggle". In the 24-25/12 counts 393 barcodes
were linked with no check (21 already on another item, 8 scanned for two items, 13 bad check digit, 1 item-code label).
- **Reader** (Android `Scanner.kt`, CameraX 1.3.4 + ML Kit barcode-scanning 17.3.0; iPhone `iphone/scan.js`): only the barcode
  inside the aim box, product types only (EAN-13/8, UPC-A/E, Code 128, Code 39), check digit, value `^[A-Za-z0-9/-]{3,40}$`,
  the same number in 3 frames. Beep + buzz. Torch, tap to focus. Bridge `ZodAndroid.scanX(json {title, more})` → results in
  `window.__scanned2(code, more)` ('' + false = closed); `scanNote(text)` = a line under the camera; `scanStop()`; the old
  `scan()` (Google's scanner) stays for older paths. CAMERA permission is asked now (also before the photo button: with
  CAMERA in the manifest ACTION_IMAGE_CAPTURE needs it).
  - **«مسح متواصل»** switch on the camera screen, off by default, saved per phone (Android pref `scan_more`, iPhone
    `zodapp|iphone|more`); offered only where it makes sense (invoice add-items, count). The same number again only after it left
    the box or 2.5 s; 60 s without a number closes the camera. app.js `scanHold()` closes it whenever the next step needs the
    screen (a window, a pick list, an unknown number); count quick mode shows «name · count» under the camera.
- **Barcode safety** (`barcodeBox` `put()`): a bad check digit is refused ("scan it again"); SMACC is searched first: already on
  this item = note; another item's code label or a barcode on another item = not linked, that item named, «عُدّ ذلك الصنف بدلاً منه» /
  «افتح ذلك الصنف» (+ delete it there, with the right); free = linked after 3 s with the item name shown large and «تراجع».
  `bcLink` refuses bad check digits too; `bcRun` still checks SMACC again before saving.
- **Name edit and barcode delete** (only when the owner allows it per phone on the dashboard: hub `x.nm`, `x.bx`, default off; also
  item card right and SMACC's تحديث button): «✎ تعديل الاسم» in the item window, «حذف باركود خطأ» list in the barcode box (asks
  first). Queue `zodapp|nmq`, run by `bcRun` after barcode links. form.js `F.icSetName(code, name, {dry})` (item card edit → name
  box → SMACC's Save, read back by its item search) and `F.icDelBarcode(code, bc, {dry})` (units tab → barcode button →
  `.DeleteIcon` → `#deleteConfirmation` «نعم» = SMACC's `DeleteItemCardCode` at once, then Cancel and read back).
  Dry runs on the live SMACC 26/12/2026 (Chrome, item 020003, SMACC's save/delete calls blocked as a safety net): name typed and
  accepted then cancelled; delete reached SMACC's «هل انت متأكد انك تريد الحذف؟» and «لا»; barcode still there. **The real
  Save / نعم has never been pressed.**
- **Change log to the office**: `zodapp|evq` (max 300) events `{t: bca|bcd|bcx|nm|lbl, at, code, name, bc, old, nw, oc, on, who, u,
  cnt}` sent in `sync` (`ev`, first 60; answer `evok`), also every 30 min while events wait. Hub keeps them (ev.json) for the
  dashboard tab «الباركود والأسماء».
- **Owner message + minimum version**: `sync` returns `msg {id,t,to}` (banner on home, ✕ = gone for good) and `minv`: an Android
  build below it is locked with «يجب تحديث التطبيق» + «تنزيل التحديث» (`ZodAndroid.openUpdate()` = latest APK; `build()` =
  versionCode). iPhones are never locked by `minv` (they update by themselves).
- **New look**: ☰ in the bar + side menu (`openDrawer`, groups البيع / المخزون / المشتريات / العملاء والتقارير, Settings, version); the
  settings tab is «المزيد» (opens the menu); swipes on the content move between tabs (RTL: finger to the right = next), past the
  ends they open the menu; phone back closes the menu first. Home tiles in the same groups, bigger buttons.
- **New customer from public pages** (owner 26/12/2026: "use the tax payer look up to fill up the name using the vat number and the
  free short address method", then "cant we use the free national address map instead?"). In `newCustSheet`: «🔎 الاسم من هيئة
  الزكاة» under the VAT box, and in the address part a «العنوان المختصر» box (4 letters + 4 digits, `shortAddr`) with «📍 املأ العنوان
  من خريطة العنوان الوطني». Owner then: "cr search gets us the vat number and the name isnt that better?" → the button (under the CR
  box, «الاسم والرقم الضريبي من هيئة الزكاة (بالسجل)») searches by the VAT number when one is typed (name only), else by the CR
  (10 digits; ZATCA's type 2 «الرقم الموحد للسجل التجاري», so an old CR not starting with 7 gets a note) and the answer fills the
  name AND the VAT number (look.js `zatcaVat`: a row labelled ضريب/VAT/Tax with a 15-digit 3…3 number, else the first such number).
  `lookOpen(kind, q, cb)`: Android `ZodAndroid.lookOpen(kind, q)` → `WebLook.kt` (full-screen WebView over the
  app, only zatca.gov.sa / maps.address.gov.sa, injects `assets/app/look.js` on every page finish) → `window.__zodLook(obj|null)`;
  iPhone opens a new tab `<url>#zodlook=<q>` and the user script (now also `@match` zatca.gov.sa and maps.address.gov.sa; the person
  may have to allow the Userscripts add-on there) answers with `opener.postMessage({zodLook})` (origin checked). Older Android apps:
  the page only. Nothing is saved; the person checks and presses SMACC save as before.
  - ZATCA `https://zatca.gov.sa/ar/eServices/Pages/TaxpayerLookup.aspx` (ASP.NET; Google reCAPTCHA v3 Enterprise; ids end
    `_ddlType` (hidden select, 3 = الرقم الضريبي, with a custom dropdown button `_ddlType_dropdown`), `_txtNumber`, `_checkBoxAgreement`,
    `_btnSubmit`, `_LblSearchResult`). look.js sets type 3 + the number; **the person ticks the terms box and presses «إرسال»** (never
    by script). The answer page was NOT seen (needs a person): look.js reads tables / two-cell rows / "label: value" for a label with
    اسم/Name inside `LblSearchResult` or around the form, shown only once the number appears as page text; else "select the name" +
    «استخدم النص المحدد». A low Google score in a WebView may make ZATCA refuse: untested.
  - Map `https://maps.address.gov.sa/?search=<SA>&component=<SA>&lang=ar` shows the card by itself (no key, no sign-in; also on a
    first visit under its welcome / location windows). Card (`div[role=presentation]`, read 26/12 for JCZB2194): short address,
    «2194 سوق غراب» (building + street), «8376» (additional no.), «حي العزيزية», «جدة», «منطقة مكة المكرمة», «23334». Not found = «لم يتم
    العثور على نتائج». The paid API (apina.address.gov.sa, free tier 100 calls a month, needs the owner's national ID to sign up) is
    not used.
  - Tested on the stand-in (`b24/look24.js` 33, CR search included: copies of the card and the ZATCA form, answer shapes guessed, app form, iPhone tab
    message). **Not on a phone; ZATCA's answer never read for real.**
- Workflow: `workflow_dispatch` input `publish` (default false); a manual run publishes a release only with it on. Build 24 compiled
  on GitHub twice (runs 24, 25), nothing published.
- Tested on the stand-in (session scratchpad `b24/ui24.js` 31 checks: groups, menu, back, swipes, reader bridge, refusals, undo,
  link saved + event, rights off/on, name edit, delete, nonstop count, camera closing, message, minimum version, English;
  `b24/lock23.js` 45; iPhone reader `b24/ios/t.js` 8 with a drawn barcode as the camera). ui24's minimum-version check sets `minv`
  only on the phone, so a hub sync that lands first clears it (flaky: 30/31 on 26/12); `b24/e2e24.js` sets it through the hub: 15/15.
  **Not on a real phone yet.**

## Build 25 / iPhone 1.0.8 (2026-12-26): new customer filled by itself, no page shown
**RELEASED 26/12/2026** (owner: "Release both"): build25 fast-forwarded into `native-invoice-view-signin` (d85d519), GitHub run 29
with publish → release `build-29` = latest and the only public one (versionCode 29; run 28 was a test compile); build-27 and
build-23 hidden (draft), old Actions copies deleted, only run 29's left. iPhone 1.0.8 went out with the same push. For the
dashboard's «أقل إصدار» use 29 to make every phone take this build.
Owner on the PC add-on 26/12/2026: "I DONT WANT A WEBSITE POPUP EVERYTIME I
ENTER THE CR AND NATIONAL ADDRESS IT SHOULD FILL AUTOMATICALLY", "WE ALREADY AGREED TO ZATCA TERMS SO ITS OK IF WE JUST MAKE IT
TICKED BY DEFULT", "WHY NOT CLICK ارسال AUTOMATICALLY? AND JUST PUTS THE INFO" (add-on 3.16.2, live and official), then for this
app "Fix the phone app".
- **look.js** = the add-on's 3.16.2 reader (ZATCA's answer table `GridView1`, «لم يتم استرجاع البيانات» in `lblMsg`, `zatcaFill(q, tick)`,
  `zatcaPress`, `zatcaRobot`) plus `quiet(kind, q, post, press)`: no bar; ticks the terms box and presses «إرسال» once per lookup
  (`press()` asks the app; the answer is a new page load and quiet runs again there), never while ZATCA's Google robot check is on
  (read live 26/12/2026: `isRecaptchaEnabled = 'false'`, token box empty). Answer `{kind, q, name, vat, said}` / `{kind, q, addr, text}`
  or `{kind, q, none: true, why: none | robot | fail | slow}`. The visible page (`run(..., tick = true)`) now ticks the box too;
  the person still presses «إرسال» there. The add-on keeps its own copy (zod-smacc-3.16.1/look.js, no `quiet`).
- **Android**: `ZodAndroid.lookQuiet(kind, q)` → `WebLook(quiet = true)`: a WebView added behind the app (index 0 of
  android.R.id.content, like the print page), no focus, no touches, 45 s at most (`why: slow`). One lookup per kind at a time
  (`looks` map; a newer one of the same kind `drop()`s the old one without an answer). `__zodLook(obj | null, kind)`.
- **Screen** (`newCustSheet`): a whole VAT number (3…3), or a 10-digit CR while the VAT box is empty, starts ZATCA by itself
  (0.7 s after typing stops); a short address (4 letters + 4 digits) starts the map (0.5 s). Started by itself = fills only empty
  boxes, a different value is offered with «ضعه»; the 🔎 / 📍 buttons replace and say «(كان: …)». Messages under each button
  (`.look-zs`, `.look-ns`), not toasts. Not found / robot check on («افتح صفحة الهيئة» = the old page in front) / no answer
  («حاول مرة أخرى», «افتح الخريطة»).
- **Build 26 / iPhone 1.0.9 (30/12/2026)**: the National Address map changed its page: the card is now a `dt`/`dd` list (المنطقة، المدينة، الحي، الشارع، رقم المبنى، الرقم الفرعي، الرمز البريدي; read by `cardRead`, the old card still by `mapRead`), and an unknown address gives a note «العنوان المشارك لم يعد متاحًا» for about 3 s (`NONE`).
- **iPhone** (user script 1.0.8): the map is read in a hidden frame of the app (`iframe name="zodlook:<Q>"`; SMACC's page sends no
  frame rules, the map allows frames); ZATCA cannot be framed and Safari opens a tab only on a tap, so a typed VAT number shows
  «اضغط هنا لجلب الاسم من هيئة الزكاة»; the tap opens ZATCA in a tab that ticks, presses «إرسال» once (sessionStorage `zodlook|p`),
  sends the name back and closes itself; if it cannot (robot check) the tab shows the page with the bar for the person.
  Relies on Userscripts running the script inside frames (its default, no `@noframes`): **untested on a real iPhone**.
- Tested 26/12 (session scratchpad `b25/look25.js` 31: https stand-ins of ZATCA's form/answer and the map on their real host
  names; quiet by VAT / CR / unknown / robot on / no second press / map / map not found; visible page ticked not pressed; the app
  screen: start by itself, same number not again, fill empty, offer «ضعه», button replaces, CR → name + VAT, robot link, closed,
  map fill + offer, both at once; iPhone: no tab by itself, map in the hidden frame, tap → tab fills, one post, closes. The test
  browser's extension did not reach frames or popups, so the built user script was run there through CDP.) Build 24 tests on
  the new files: look24 29/33 (the 4 = toasts now messages, and the iPhone map tab answering by itself), ui24 30/31 (the known
  flaky minimum-version check), e2e24 15/15. **Not on a phone; the real ZATCA was only read by the PC add-on (3.16.2).**

## iPhone version (free, in Safari; first built 2026-12-10, version 1.0.0)
The owner asked for iPhones without Apple's $99 a year. `iphone/` holds the same screens as one user script for
Safari's free "Userscripts" add-on. **Never run on a real iPhone or the real SMACC yet**: tested in Chromium at
iPhone size on a stand-in SMACC, and the scanner on photos of real boxes.
- `tools/build_iphone.py` packs index.html + app.css + form.js + app.js (the Android assets) with `iphone/scan.js`,
  `iphone/shell.js` and `iphone/iphone.css` into `iphone/zod-smacc.user.js` (+ `.meta.js`). **After any change to the
  app's screens: raise `iphone/VERSION`, run it, commit the output.** iPhones update from the pushed branch, so a
  push is the release (no GitHub build needed).
- SMACC answers 404 at `/zod-app/`; the script swaps that page for the app. Seeing the 404 = the add-on is off.
- `shell.js` gives the screens `window.ZodAndroid` with `iphone: true` and only `version, setLang, expectLogin, scan,
  saveFile, printPage`. No saved login (Safari's passwords), no `sharePdf` (one print / PDF button), no recorder.
  In app.js these differences hang on `IOS`; "Edit in SMACC" is hidden there (it needs the Chrome add-on's code).
- Print opens PrintReport in its own tab with a blue bar (the script waits for `#HdivMain`, then asks to print).
- Storage: `zodapp|cidx` and `zodapp|cbm` live only in IndexedDB; counts, count list, barcode and picture queues in
  both IndexedDB and localStorage (small quota; iOS 16 could empty localStorage after a quota error). `shell.js` wraps
  `Storage.prototype`, so app.js keeps using localStorage.
- Hidden SMACC frames sit behind the app (`window.ZOD_FRAME`), not off screen: Safari slows those down.
- `scan.js` is our own reader (EAN-13/8, UPC-A, Code 128, Code 39; no QR). A number needs several matching lines.

## Build
No Android SDK access from Claude's sandbox (Google Maven is blocked): **GitHub Actions is the
compiler**. Push to `main` → `.github/workflows/build.yml` → signed `ZOD-SMACC.apk` in Releases
(`gh run watch`, `gh release download`). The signing keystore is committed on purpose so each build
installs over the last. The repo is public: the owner was told the key and its password are visible and
chose on 2026-11-23 to keep the project public; don't ask again. Test `app.js` locally with a mock server + headless Chrome.

## Rules agreed with the owner
- Never type the owner's SMACC password anywhere. They log in themselves.
- Don't guess how SMACC saves things: a wrong invoice is reported to ZATCA and can't be undone. Build a
  create/save screen only from a recording of that exact action, and tell the owner what is untested.
- Don't commit recordings or HAR files (they hold customer and sales data, and HARs hold a session cookie).

## What SMACC's calls look like (from the owner's recording)
All are `POST`, `Content-Type: application/json; charset=utf-8`, body in SMACC's single-quote style,
answer `{"d": ...}` where `d` is often a JSON string. SMACC answers one request at a time per login.

Lists (every document page): `<Page>.aspx/LoadPageListing`
`{ 'CurrentPage' : '1', 'RecordsPerPage' : '10' ,'DDLSearchSelectedValue' : '0', 'SearchText' : '' }`
→ `{pageList, totalRecords, totalPages}`. Oldest first (newest = last page). Search: put a field name in
`DDLSearchSelectedValue` (`InvoiceNumber`, `DocumentNumber`, `CustomerName`, `SupplierName`, `CustomerCode`).
Pages: `/Inventory/SalesInvoicePage`, `SalesReturnPage`, `SalesQuotationPage`, `PurchaseInvoicePage`,
`PurchaseReturnPage`, `StockTransferPage`, `CustomersPage` (`LoadRec { 'key' : '<code>'}` = one customer).

`/WebServices/CommonWebService.asmx/`: `AutoCompleteSmartCodeNameSearch` (items; `codeOrName` =
btoa(encodeURIComponent(text)); rows `code<-|->name<-|-> | price<-|-> | stock`), `SelectItemCardUnitString`
(units, cost, `PriceChannelDetails` "1|name|price|1;2|…"), `SelectItemCardCurrentStockInAllWarehouses`,
`SelectItemCardDetailString`, `SelectInventoryCost`, `CalculateTaxAmounts`, `AutoCompleteSearchCodeName`
(`table`: `INV_WarehouseNames`, `INV_SalesmanNames`), `SelectPriorityPriceChannels`, `GetSmaccDate`.
Dashboard: `/Default.aspx/Select_Graph_FooterValues` and `GetChartData` (chart ids 408 sales, 409 sales
returns, 403 purchases, 404 purchase returns; dates `dd/mm/yyyy`).
Print: `/Inventory/PrintReport.aspx?page_id=403003&record_number=<btoa(invoice no)>` (sales invoice;
the sales return page's id is 403004, from its SelectZATCAWarningAndErrors call; its print is unverified).

Opening a saved document (seen 23/11/2026 in SMACC's own pages, view only): `<Page>.aspx/LoadRec`
`{ 'key' : '<no>', 'rowIndex' : '0'}` → header JSON (~280 fields), plus per page: PurchaseInvoicePage
adds `, 'invoiceDate' : ''`; SalesQuotationPage adds `, 'isProcessTypeCall' : 'false', 'warehouseCode' : '',
'salesmanCode' : '', 'quotationDate' : ''`. Lines: Sales/PurchaseInvoicePage `LoadInvoiceDetails
{ 'orderNumber' : '<no>'}`, Sales/PurchaseReturnPage `LoadReturnDetails { 'documentNumber' : '<no>'}`,
StockTransferPage `LoadItemDetails { 'key' : '<no>'}`, SalesQuotationPage `LoadQuotationDetails { 'key' : '<no>'}`.
PaymentType: sales 1 نقدي, 2 أجل, 3 البنك, 4 الشبكة, 6 الدفع عند الاستلام, 7 الدفع الالكتروني; purchases
1 نقدي, 2 أجل, 3 البنك; sales return 1 نقدي, 2 على الحساب. TaxCategoryCode 1 ضريبية, 2 مبسطة.

### Saving a sales invoice (ONE sample only: credit sale, customer with VAT number, one item)
On `/Inventory/SalesInvoicePage.aspx/`, in this order, state held in the server session:
1. `IsNewRecordAllowed`; `CommonWebService/ValidateDateOnServer {'date','validationOption':'4'}`;
   `GetCreditLimit { customerCode, salesmanCode, creditAmount }`
2. `CollectHeader { 'data' : '<JSON string, ~180 fields>' }` → "success"
3. `CollectGrid { 'data' : '<JSON array, one object per line, ~95 fields>' }` → "success"
4. `CheckPostingAccountSetup { warehouseCode, paymentType, isAccountLinked }` → posting rows (server-computed)
5. `CollectPostingAccounts { "data" : "<those rows>" }` → "success"
6. `SaveRec { isAuto:"true", isInserting:"true", warehouseCode, paymentType, isAccountLinked:"true",
   isBatchDataReq:"false", isZATCAReGenerateInvoice:"false" }` → `success||INV-110539`
Names in header/grid (`CustomerName`, `WarehouseName`, `SalesmanName`, `ItemName`, `UnitName`) are
btoa(encodeURIComponent(text)). In the sample: `PaymentType "2"`, `TaxCategoryCode "1"`, `ProcessType "0"`,
`OtherBuyerID "CRN"`, tax group `SalesTax15`, `PriceChannelCode "1"`. **Unknown:** the values for a cash
sale, a simplified (walk-in) invoice, discounts, several lines, other units. Do not ship native creation
until recordings cover those.

## Next steps
0. Owner: make one real cash sale from the app with "Record for Claude" on; check it in SMACC; send the
   recording. Then a return the same way. Fix whatever differs before relying on it. Same for the first
   new customer, the first stock adjustment and the first opening stock entry.
0b. Test on the owner's phone over USB (adb in the session scratchpad; owner offered): auto sign-in,
   sign-out recovery, scanner, CSV save/share, language switch (AppCompat recreates the activity once).
1. Get recordings (phone recorder, or on PC: Claude in Chrome with the owner logged in, or a HAR
   started after login) of: a cash invoice for a walk-in customer with two items; an invoice for a
   VAT-registered customer; opening an existing sales and purchase invoice; a sales return; a stock
   transfer; each report they use; anything else they do regularly.
2. From those: native invoice view (item lines), then native sales invoice creation, then returns,
   transfers, reports. Remove each link to SMACC's web screen as its native screen lands.
3. Ask the owner how build 3 behaves on their phone (auto sign-in especially).
4. The owner should cancel test invoice INV-110539 (34.50) if it was only a test, and was advised to
   change their SMACC password after pasting it into a chat.
