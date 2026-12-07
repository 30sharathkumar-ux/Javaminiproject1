package miniProject.library;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;

/**
 * Localhost HTTP server exposing the Java Library Management System over REST and serving a static Web UI.
 */
public class LibraryWebServer {
    private static final int DEFAULT_PORT = 8080;
    private static final int MAX_CAPACITY = 100;
    private static final int MAX_ACTIVITY_ENTRIES = 40;
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm:ss");

    private Library library;
    private final Deque<ActivityEntry> activityLog = new ArrayDeque<>();
    private final Path webRoot;

    public LibraryWebServer(Path webRoot) {
        this.webRoot = webRoot;
        this.library = initializeLibrary();
    }

    public static void main(String[] args) throws IOException {
        int port = resolvePort(args);
        Path webRoot = resolveWebRoot();

        LibraryWebServer appServer = new LibraryWebServer(webRoot);
        HttpServer server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), port), 0);
        server.setExecutor(Executors.newFixedThreadPool(4));

        server.createContext("/api/state", appServer.wrapApi(appServer::handleState));
        server.createContext("/api/items", appServer.wrapApi(appServer::handleItems));
        server.createContext("/api/patrons", appServer.wrapApi(appServer::handlePatrons));
        server.createContext("/api/loans/issue", appServer.wrapApi(appServer::handleIssue));
        server.createContext("/api/loans/return", appServer.wrapApi(appServer::handleReturn));
        server.createContext("/api/loans/lost", appServer.wrapApi(appServer::handleLost));
        server.createContext("/api/storage/save", appServer.wrapApi(appServer::handleSave));
        server.createContext("/api/storage/reload", appServer.wrapApi(appServer::handleReload));
        server.createContext("/", appServer::handleStatic);

        server.start();
        String url = "http://localhost:" + port;
        System.out.println("====================================================");
        System.out.println("  Library Management System - Localhost Web Server");
        System.out.println("  URL:      " + url);
        System.out.println("  Web Root: " + webRoot.toAbsolutePath());
        System.out.println("  Press Ctrl+C to stop the server.");
        System.out.println("====================================================");
    }

    private static int resolvePort(String[] args) {
        if (args != null && args.length > 0) {
            try {
                int parsed = Integer.parseInt(args[0].trim());
                if (parsed > 0 && parsed <= 65535) {
                    return parsed;
                }
            } catch (NumberFormatException ignored) {
                System.out.println("Invalid port argument '" + args[0] + "', falling back to default.");
            }
        }
        String envPort = System.getenv("PORT");
        if (envPort != null && !envPort.trim().isEmpty()) {
            try {
                int parsed = Integer.parseInt(envPort.trim());
                if (parsed > 0 && parsed <= 65535) {
                    return parsed;
                }
            } catch (NumberFormatException ignored) {
                // Use default port
            }
        }
        return DEFAULT_PORT;
    }

    private static Path resolveWebRoot() {
        Path direct = Paths.get("web");
        if (Files.isDirectory(direct)) {
            return direct;
        }
        Path nested = Paths.get("JAVA_miniProject-main", "web");
        if (Files.isDirectory(nested)) {
            return nested;
        }
        return direct;
    }

    private synchronized Library initializeLibrary() {
        Library lib = new Library(MAX_CAPACITY, MAX_CAPACITY);
        boolean loadedCatalog = FileManager.catalogFileExists();
        if (loadedCatalog) {
            for (LibraryItem item : FileManager.loadCatalog()) {
                lib.addItem(item);
            }
        } else {
            // Seed initial catalog matching LibraryApp.java
            lib.addItem(new Book("B101", "Clean Code", "Robert C. Martin"));
            lib.addItem(new Book("B102", "Effective Java", "Joshua Bloch"));
            lib.addItem(new Magazine("M201", "Wired Tech Magazine", 342));
            lib.addItem(new AudioBook("A301", "Atomic Habits", 5.5));
        }

        boolean loadedPatrons = FileManager.patronsFileExists();
        if (loadedPatrons) {
            for (Patron patron : FileManager.loadPatrons(lib)) {
                lib.registerMember(patron);
            }
        } else {
            lib.registerMember(new Patron("P101", "Aarav Sharma"));
            lib.registerMember(new Patron("P102", "Vanshu Jain"));
        }

        if (!loadedCatalog) {
            FileManager.saveCatalog(Arrays.asList(lib.getCatalogItems()));
        }
        if (!loadedPatrons) {
            FileManager.savePatrons(Arrays.asList(lib.getMembers()));
        }

        recordActivity("info", "System Ready",
                "Loaded " + lib.getCatalogCount() + " catalog items and " + lib.getMemberCount() + " patrons.");
        return lib;
    }

    private synchronized void persistState() {
        FileManager.saveCatalog(Arrays.asList(library.getCatalogItems()));
        FileManager.savePatrons(Arrays.asList(library.getMembers()));
    }

    private synchronized void recordActivity(String level, String action, String detail) {
        if (activityLog.size() >= MAX_ACTIVITY_ENTRIES) {
            activityLog.removeLast();
        }
        String timestamp = LocalTime.now().format(TIME_FMT);
        activityLog.addFirst(new ActivityEntry(timestamp, level, action, detail));
    }

    private HttpHandler wrapApi(ApiHandler handler) {
        return exchange -> {
            try {
                if ("OPTIONS".equalsIgnoreCase(exchange.getRequestMethod())) {
                    addCorsHeaders(exchange.getResponseHeaders());
                    exchange.sendResponseHeaders(204, -1);
                    return;
                }
                handler.handle(exchange);
            } catch (IllegalArgumentException e) {
                sendJsonError(exchange, 400, e.getMessage());
            } catch (Exception e) {
                e.printStackTrace();
                sendJsonError(exchange, 500, "Internal server error: " + e.getMessage());
            } finally {
                exchange.close();
            }
        };
    }

    private void handleState(HttpExchange exchange) throws IOException {
        if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJsonError(exchange, 405, "Method not allowed.");
            return;
        }
        String json;
        synchronized (this) {
            json = buildStateJson();
        }
        sendJson(exchange, 200, json);
    }

    private void handleItems(HttpExchange exchange) throws IOException {
        String method = exchange.getRequestMethod().toUpperCase();
        if ("GET".equals(method)) {
            Map<String, String> query = parseQueryParams(exchange.getRequestURI().getRawQuery());
            String q = query.getOrDefault("q", "");
            String typeFilter = query.getOrDefault("type", "ALL").trim().toUpperCase();
            String statusFilter = query.getOrDefault("status", "ALL").trim().toUpperCase();

            String json;
            synchronized (this) {
                List<LibraryItem> matched = library.searchByTitle(q);
                List<LibraryItem> filtered = new ArrayList<>();
                for (LibraryItem item : matched) {
                    if (!"ALL".equals(typeFilter) && !item.getItemType().equalsIgnoreCase(typeFilter)) {
                        continue;
                    }
                    String status = itemStatus(item).toUpperCase();
                    if (!"ALL".equals(statusFilter) && !status.equals(statusFilter)) {
                        continue;
                    }
                    filtered.add(item);
                }
                json = buildItemsArrayJson(filtered.toArray(new LibraryItem[0]));
            }
            sendJson(exchange, 200, json);
            return;
        }

        if ("POST".equals(method)) {
            Map<String, String> body = JsonUtil.parseFlatObject(readRequestBody(exchange));
            String type = requireNonEmpty(body.get("type"), "Item type is required.").toUpperCase();
            String id = requireNonEmpty(body.get("id"), "Item ID is required.");
            String title = requireNonEmpty(body.get("title"), "Title is required.");

            LibraryItem newItem;
            switch (type) {
                case "BOOK":
                    String author = requireNonEmpty(body.get("author"), "Author is required for a Book.");
                    newItem = new Book(id, title, author);
                    break;
                case "MAGAZINE":
                    int issueNumber = parsePositiveInt(body.get("issueNumber"), "Issue number must be a positive integer.");
                    newItem = new Magazine(id, title, issueNumber);
                    break;
                case "AUDIOBOOK":
                    double durationHours = parsePositiveDouble(body.get("durationHours"), "Duration hours must be greater than 0.");
                    newItem = new AudioBook(id, title, durationHours);
                    break;
                default:
                    throw new IllegalArgumentException("Unsupported item type '" + type + "'. Use BOOK, MAGAZINE, or AUDIOBOOK.");
            }

            String responseJson;
            synchronized (this) {
                if (library.findItem(id) != null) {
                    sendJsonError(exchange, 409, "An item with ID '" + id + "' already exists.");
                    return;
                }
                if (library.getCatalogCount() >= library.getCatalogCapacity()) {
                    sendJsonError(exchange, 409, "Catalog capacity (" + library.getCatalogCapacity() + ") is full.");
                    return;
                }
                library.addItem(newItem);
                persistState();
                recordActivity("success", "Catalog Item Added",
                        "[" + newItem.getId() + "] (" + newItem.getItemType() + ") \"" + newItem.getTitle() + "\"");
                responseJson = "{\"success\":true,\"message\":" + JsonUtil.quote("Added " + newItem.getItemType() + " \"" + newItem.getTitle() + "\".")
                        + ",\"item\":" + buildItemJson(newItem) + "}";
            }
            sendJson(exchange, 201, responseJson);
            return;
        }

        sendJsonError(exchange, 405, "Method not allowed.");
    }

    private void handlePatrons(HttpExchange exchange) throws IOException {
        String method = exchange.getRequestMethod().toUpperCase();
        if ("GET".equals(method)) {
            String json;
            synchronized (this) {
                json = buildPatronsArrayJson(library.getMembers());
            }
            sendJson(exchange, 200, json);
            return;
        }

        if ("POST".equals(method)) {
            Map<String, String> body = JsonUtil.parseFlatObject(readRequestBody(exchange));
            String memberId = requireNonEmpty(body.get("memberId"), "Member ID is required.");
            String name = requireNonEmpty(body.get("name"), "Patron name is required.");

            String responseJson;
            synchronized (this) {
                if (library.findMember(memberId) != null) {
                    sendJsonError(exchange, 409, "A patron with Member ID '" + memberId + "' is already registered.");
                    return;
                }
                if (library.getMemberCount() >= library.getMemberCapacity()) {
                    sendJsonError(exchange, 409, "Member directory capacity (" + library.getMemberCapacity() + ") is full.");
                    return;
                }
                Patron patron = new Patron(memberId, name);
                library.registerMember(patron);
                persistState();
                recordActivity("success", "Patron Registered",
                        "[" + patron.getMemberId() + "] " + patron.getName());
                responseJson = "{\"success\":true,\"message\":" + JsonUtil.quote("Registered patron " + patron.getName() + ".")
                        + ",\"patron\":" + buildPatronJson(patron) + "}";
            }
            sendJson(exchange, 201, responseJson);
            return;
        }

        sendJsonError(exchange, 405, "Method not allowed.");
    }

    private void handleIssue(HttpExchange exchange) throws IOException {
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJsonError(exchange, 405, "Method not allowed.");
            return;
        }
        Map<String, String> body = JsonUtil.parseFlatObject(readRequestBody(exchange));
        String itemId = requireNonEmpty(body.get("itemId"), "Item ID is required.");
        String memberId = requireNonEmpty(body.get("memberId"), "Member ID is required.");

        String responseJson;
        synchronized (this) {
            LibraryItem item = library.findItem(itemId);
            if (item == null) {
                sendJsonError(exchange, 404, "Item [" + itemId + "] was not found.");
                return;
            }
            Patron patron = library.findMember(memberId);
            if (patron == null) {
                sendJsonError(exchange, 404, "Patron [" + memberId + "] was not found.");
                return;
            }
            if (item.isLost()) {
                sendJsonError(exchange, 409, "Item [" + item.getId() + "] is marked as lost and cannot be issued.");
                return;
            }
            if (item.isIssued()) {
                Patron holder = library.findBorrowerOfItem(item.getId());
                String holderText = holder != null ? " to " + holder.getName() + " [" + holder.getMemberId() + "]" : "";
                sendJsonError(exchange, 409, "Item [" + item.getId() + "] is already issued" + holderText + ".");
                return;
            }
            if (!patron.canBorrow()) {
                sendJsonError(exchange, 409, patron.getName() + " has reached the max borrowing limit (" + patron.getMaxBorrowLimit() + " items).");
                return;
            }

            boolean issued = library.issueItemToMember(item.getId(), patron.getMemberId());
            if (!issued) {
                sendJsonError(exchange, 409, "Unable to issue item.");
                return;
            }
            persistState();
            String msg = "Issued \"" + item.getTitle() + "\" to " + patron.getName() + " (max " + item.getMaxLoanDays() + " days).";
            recordActivity("success", "Item Issued", msg);
            responseJson = "{\"success\":true,\"message\":" + JsonUtil.quote(msg)
                    + ",\"maxLoanDays\":" + item.getMaxLoanDays() + "}";
        }
        sendJson(exchange, 200, responseJson);
    }

    private void handleReturn(HttpExchange exchange) throws IOException {
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJsonError(exchange, 405, "Method not allowed.");
            return;
        }
        Map<String, String> body = JsonUtil.parseFlatObject(readRequestBody(exchange));
        String itemId = requireNonEmpty(body.get("itemId"), "Item ID is required.");
        String memberId = body.get("memberId") != null ? body.get("memberId").trim() : "";
        int daysKept = parseNonNegativeInt(body.get("daysKept"), "Days kept must be 0 or greater.");

        String responseJson;
        synchronized (this) {
            LibraryItem item = library.findItem(itemId);
            if (item == null) {
                sendJsonError(exchange, 404, "Item [" + itemId + "] was not found.");
                return;
            }
            if (item.isLost()) {
                sendJsonError(exchange, 409, "Item [" + item.getId() + "] is marked as lost and cannot be returned.");
                return;
            }
            Patron patron = memberId.isEmpty() ? library.findBorrowerOfItem(item.getId()) : library.findMember(memberId);
            if (patron == null) {
                sendJsonError(exchange, 404, memberId.isEmpty()
                        ? "No patron currently holds item [" + item.getId() + "]."
                        : "Patron [" + memberId + "] was not found.");
                return;
            }
            if (!patron.hasBorrowedItem(item.getId())) {
                sendJsonError(exchange, 409, patron.getName() + " does not have [" + item.getId() + "] checked out.");
                return;
            }

            int allowedDays = item.getMaxLoanDays();
            int overdueDays = library.calculateOverdueDays(item, daysKept);
            double fine = library.calculateFineForReturn(item, daysKept);

            boolean returned = library.returnItemFromMember(item.getId(), patron.getMemberId(), daysKept);
            if (!returned) {
                sendJsonError(exchange, 409, "Unable to return item.");
                return;
            }
            persistState();

            String msg = overdueDays > 0
                    ? "Returned \"" + item.getTitle() + "\" from " + patron.getName() + " (" + overdueDays + " days overdue, fine ₹" + formatMoney(fine) + ")."
                    : "Returned \"" + item.getTitle() + "\" from " + patron.getName() + " on time (no fine).";
            recordActivity(overdueDays > 0 ? "warn" : "success", "Item Returned", msg);

            responseJson = "{\"success\":true"
                    + ",\"message\":" + JsonUtil.quote(msg)
                    + ",\"allowedDays\":" + allowedDays
                    + ",\"daysKept\":" + daysKept
                    + ",\"overdueDays\":" + overdueDays
                    + ",\"fine\":" + fine
                    + "}";
        }
        sendJson(exchange, 200, responseJson);
    }

    private void handleLost(HttpExchange exchange) throws IOException {
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJsonError(exchange, 405, "Method not allowed.");
            return;
        }
        Map<String, String> body = JsonUtil.parseFlatObject(readRequestBody(exchange));
        String itemId = requireNonEmpty(body.get("itemId"), "Item ID is required.");
        String memberId = body.get("memberId") != null ? body.get("memberId").trim() : "";
        double replacementFee = parseNonNegativeDouble(body.get("replacementFee"), "Replacement fee must be 0 or greater.");

        String responseJson;
        synchronized (this) {
            LibraryItem item = library.findItem(itemId);
            if (item == null) {
                sendJsonError(exchange, 404, "Item [" + itemId + "] was not found.");
                return;
            }
            if (item.isLost()) {
                sendJsonError(exchange, 409, "Item [" + item.getId() + "] is already flagged as lost.");
                return;
            }
            Patron patron = memberId.isEmpty() ? library.findBorrowerOfItem(item.getId()) : library.findMember(memberId);
            if (patron == null) {
                sendJsonError(exchange, 404, memberId.isEmpty()
                        ? "No patron currently holds item [" + item.getId() + "]."
                        : "Patron [" + memberId + "] was not found.");
                return;
            }
            if (!patron.hasBorrowedItem(item.getId())) {
                sendJsonError(exchange, 409, patron.getName() + " does not have [" + item.getId() + "] checked out.");
                return;
            }

            boolean reported = library.reportLostItem(item.getId(), patron.getMemberId(), replacementFee);
            if (!reported) {
                sendJsonError(exchange, 409, "Unable to report item as lost.");
                return;
            }
            persistState();

            String msg = "Reported \"" + item.getTitle() + "\" LOST by " + patron.getName() + " (replacement fee ₹" + formatMoney(replacementFee) + ").";
            recordActivity("error", "Lost Item Reported", msg);
            responseJson = "{\"success\":true"
                    + ",\"message\":" + JsonUtil.quote(msg)
                    + ",\"replacementFee\":" + replacementFee
                    + "}";
        }
        sendJson(exchange, 200, responseJson);
    }

    private void handleSave(HttpExchange exchange) throws IOException {
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJsonError(exchange, 405, "Method not allowed.");
            return;
        }
        synchronized (this) {
            persistState();
            recordActivity("info", "Disk Snapshot Saved", "Saved catalog.txt and patrons.txt.");
        }
        sendJson(exchange, 200, "{\"success\":true,\"message\":\"Saved catalog.txt and patrons.txt.\"}");
    }

    private void handleReload(HttpExchange exchange) throws IOException {
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJsonError(exchange, 405, "Method not allowed.");
            return;
        }
        String json;
        synchronized (this) {
            this.library = initializeLibrary();
            recordActivity("info", "Disk Reloaded", "Reloaded state from catalog.txt and patrons.txt.");
            json = buildStateJson();
        }
        sendJson(exchange, 200, json);
    }

    private void handleStatic(HttpExchange exchange) throws IOException {
        try {
            if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())) {
                sendText(exchange, 405, "Method Not Allowed", "text/plain; charset=utf-8");
                return;
            }
            String rawPath = exchange.getRequestURI().getPath();
            String relative = "/".equals(rawPath) ? "index.html" : rawPath.replaceFirst("^/+", "");
            if (relative.contains("..")) {
                sendText(exchange, 403, "Forbidden", "text/plain; charset=utf-8");
                return;
            }

            Path normalizedRoot = webRoot.toAbsolutePath().normalize();
            Path target = normalizedRoot.resolve(relative).normalize();
            if (!target.startsWith(normalizedRoot) || !Files.isRegularFile(target)) {
                sendText(exchange, 404, "Not Found", "text/plain; charset=utf-8");
                return;
            }

            byte[] content = Files.readAllBytes(target);
            Headers headers = exchange.getResponseHeaders();
            headers.set("Content-Type", contentTypeFor(target.getFileName().toString()));
            headers.set("Cache-Control", "no-store");
            exchange.sendResponseHeaders(200, content.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(content);
            }
        } finally {
            exchange.close();
        }
    }

    private String buildStateJson() {
        LibraryItem[] items = library.getCatalogItems();
        Patron[] patrons = library.getMembers();
        int availableCount = 0;
        int issuedCount = 0;
        int lostCount = 0;
        for (LibraryItem item : items) {
            if (item.isLost()) {
                lostCount++;
            } else if (item.isIssued()) {
                issuedCount++;
            } else {
                availableCount++;
            }
        }

        StringBuilder sb = new StringBuilder();
        sb.append("{");
        sb.append("\"summary\":{");
        sb.append("\"totalItems\":").append(items.length).append(',');
        sb.append("\"availableItems\":").append(availableCount).append(',');
        sb.append("\"issuedItems\":").append(issuedCount).append(',');
        sb.append("\"lostItems\":").append(lostCount).append(',');
        sb.append("\"catalogCapacity\":").append(library.getCatalogCapacity()).append(',');
        sb.append("\"totalPatrons\":").append(patrons.length).append(',');
        sb.append("\"memberCapacity\":").append(library.getMemberCapacity()).append(',');
        sb.append("\"catalogFileExists\":").append(FileManager.catalogFileExists()).append(',');
        sb.append("\"patronsFileExists\":").append(FileManager.patronsFileExists());
        sb.append("},");
        sb.append("\"items\":").append(buildItemsArrayJson(items)).append(',');
        sb.append("\"patrons\":").append(buildPatronsArrayJson(patrons)).append(',');
        sb.append("\"activities\":").append(buildActivitiesJson());
        sb.append("}");
        return sb.toString();
    }

    private String buildItemsArrayJson(LibraryItem[] items) {
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < items.length; i++) {
            if (i > 0) sb.append(',');
            sb.append(buildItemJson(items[i]));
        }
        sb.append("]");
        return sb.toString();
    }

    private String buildItemJson(LibraryItem item) {
        Patron borrower = library.findBorrowerOfItem(item.getId());
        String metadataLabel;
        String metadataValue;
        String fineRule;

        if (item instanceof Book) {
            Book b = (Book) item;
            metadataLabel = "Author";
            metadataValue = b.getAuthor();
            fineRule = "₹5/day overdue";
        } else if (item instanceof Magazine) {
            Magazine m = (Magazine) item;
            metadataLabel = "Issue No";
            metadataValue = "#" + m.getIssueNumber();
            fineRule = "₹10/day overdue";
        } else if (item instanceof AudioBook) {
            AudioBook a = (AudioBook) item;
            metadataLabel = "Duration";
            metadataValue = a.getDurationHours() + " hrs";
            fineRule = "₹2/day + ₹25 if > 5 days";
        } else {
            metadataLabel = "Details";
            metadataValue = "-";
            fineRule = "Standard";
        }

        StringBuilder sb = new StringBuilder("{");
        sb.append("\"id\":").append(JsonUtil.quote(item.getId())).append(',');
        sb.append("\"type\":").append(JsonUtil.quote(item.getItemType())).append(',');
        sb.append("\"title\":").append(JsonUtil.quote(item.getTitle())).append(',');
        sb.append("\"metadataLabel\":").append(JsonUtil.quote(metadataLabel)).append(',');
        sb.append("\"metadataValue\":").append(JsonUtil.quote(metadataValue)).append(',');
        sb.append("\"maxLoanDays\":").append(item.getMaxLoanDays()).append(',');
        sb.append("\"fineRule\":").append(JsonUtil.quote(fineRule)).append(',');
        sb.append("\"isIssued\":").append(item.isIssued()).append(',');
        sb.append("\"isLost\":").append(item.isLost()).append(',');
        sb.append("\"status\":").append(JsonUtil.quote(itemStatus(item))).append(',');
        sb.append("\"borrowerId\":").append(JsonUtil.quote(borrower != null ? borrower.getMemberId() : null)).append(',');
        sb.append("\"borrowerName\":").append(JsonUtil.quote(borrower != null ? borrower.getName() : null));
        sb.append("}");
        return sb.toString();
    }

    private String buildPatronsArrayJson(Patron[] patrons) {
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < patrons.length; i++) {
            if (i > 0) sb.append(',');
            sb.append(buildPatronJson(patrons[i]));
        }
        sb.append("]");
        return sb.toString();
    }

    private String buildPatronJson(Patron patron) {
        LibraryItem[] borrowed = patron.getBorrowedItems();
        StringBuilder sb = new StringBuilder("{");
        sb.append("\"memberId\":").append(JsonUtil.quote(patron.getMemberId())).append(',');
        sb.append("\"name\":").append(JsonUtil.quote(patron.getName())).append(',');
        sb.append("\"borrowedCount\":").append(patron.getBorrowedCount()).append(',');
        sb.append("\"maxBorrowLimit\":").append(patron.getMaxBorrowLimit()).append(',');
        sb.append("\"canBorrow\":").append(patron.canBorrow()).append(',');
        sb.append("\"borrowedItems\":[");
        for (int i = 0; i < borrowed.length; i++) {
            if (i > 0) sb.append(',');
            sb.append("{");
            sb.append("\"id\":").append(JsonUtil.quote(borrowed[i].getId())).append(',');
            sb.append("\"title\":").append(JsonUtil.quote(borrowed[i].getTitle())).append(',');
            sb.append("\"type\":").append(JsonUtil.quote(borrowed[i].getItemType())).append(',');
            sb.append("\"maxLoanDays\":").append(borrowed[i].getMaxLoanDays());
            sb.append("}");
        }
        sb.append("]}");
        return sb.toString();
    }

    private String buildActivitiesJson() {
        StringBuilder sb = new StringBuilder("[");
        int idx = 0;
        for (ActivityEntry entry : activityLog) {
            if (idx++ > 0) sb.append(',');
            sb.append("{");
            sb.append("\"time\":").append(JsonUtil.quote(entry.time)).append(',');
            sb.append("\"level\":").append(JsonUtil.quote(entry.level)).append(',');
            sb.append("\"action\":").append(JsonUtil.quote(entry.action)).append(',');
            sb.append("\"detail\":").append(JsonUtil.quote(entry.detail));
            sb.append("}");
        }
        sb.append("]");
        return sb.toString();
    }

    private static String itemStatus(LibraryItem item) {
        if (item.isLost()) return "Lost";
        return item.isIssued() ? "Issued" : "Available";
    }

    private static String formatMoney(double amount) {
        return amount == Math.floor(amount) ? String.valueOf((long) amount) : String.format("%.2f", amount);
    }

    private static String readRequestBody(HttpExchange exchange) throws IOException {
        try (InputStream in = exchange.getRequestBody()) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private static Map<String, String> parseQueryParams(String rawQuery) {
        Map<String, String> params = new LinkedHashMap<>();
        if (rawQuery == null || rawQuery.isEmpty()) {
            return params;
        }
        for (String pair : rawQuery.split("&")) {
            int eq = pair.indexOf('=');
            if (eq >= 0) {
                String key = URLDecoder.decode(pair.substring(0, eq), StandardCharsets.UTF_8);
                String val = URLDecoder.decode(pair.substring(eq + 1), StandardCharsets.UTF_8);
                params.put(key, val);
            } else {
                params.put(URLDecoder.decode(pair, StandardCharsets.UTF_8), "");
            }
        }
        return params;
    }

    private static String requireNonEmpty(String value, String errorMessage) {
        if (value == null || value.trim().isEmpty()) {
            throw new IllegalArgumentException(errorMessage);
        }
        return value.trim();
    }

    private static int parsePositiveInt(String raw, String errorMessage) {
        try {
            int val = Integer.parseInt(requireNonEmpty(raw, errorMessage));
            if (val <= 0) throw new IllegalArgumentException(errorMessage);
            return val;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(errorMessage);
        }
    }

    private static int parseNonNegativeInt(String raw, String errorMessage) {
        try {
            int val = Integer.parseInt(requireNonEmpty(raw, errorMessage));
            if (val < 0) throw new IllegalArgumentException(errorMessage);
            return val;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(errorMessage);
        }
    }

    private static double parsePositiveDouble(String raw, String errorMessage) {
        try {
            double val = Double.parseDouble(requireNonEmpty(raw, errorMessage));
            if (Double.isNaN(val) || Double.isInfinite(val) || val <= 0) {
                throw new IllegalArgumentException(errorMessage);
            }
            return val;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(errorMessage);
        }
    }

    private static double parseNonNegativeDouble(String raw, String errorMessage) {
        try {
            double val = Double.parseDouble(requireNonEmpty(raw, errorMessage));
            if (Double.isNaN(val) || Double.isInfinite(val) || val < 0) {
                throw new IllegalArgumentException(errorMessage);
            }
            return val;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(errorMessage);
        }
    }

    private static void addCorsHeaders(Headers headers) {
        headers.set("Access-Control-Allow-Origin", "*");
        headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        headers.set("Access-Control-Allow-Headers", "Content-Type");
    }

    private static void sendJson(HttpExchange exchange, int status, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        Headers headers = exchange.getResponseHeaders();
        addCorsHeaders(headers);
        headers.set("Content-Type", "application/json; charset=utf-8");
        headers.set("Cache-Control", "no-store");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }

    private static void sendJsonError(HttpExchange exchange, int status, String message) throws IOException {
        sendJson(exchange, status, "{\"success\":false,\"error\":" + JsonUtil.quote(message) + "}");
    }

    private static void sendText(HttpExchange exchange, int status, String body, String contentType) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", contentType);
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }

    private static String contentTypeFor(String fileName) {
        String lower = fileName.toLowerCase();
        if (lower.endsWith(".html")) return "text/html; charset=utf-8";
        if (lower.endsWith(".css")) return "text/css; charset=utf-8";
        if (lower.endsWith(".js")) return "application/javascript; charset=utf-8";
        if (lower.endsWith(".json")) return "application/json; charset=utf-8";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        return "application/octet-stream";
    }

    @FunctionalInterface
    private interface ApiHandler {
        void handle(HttpExchange exchange) throws IOException;
    }

    private static final class ActivityEntry {
        final String time;
        final String level;
        final String action;
        final String detail;

        ActivityEntry(String time, String level, String action, String detail) {
            this.time = time;
            this.level = level;
            this.action = action;
            this.detail = detail;
        }
    }
}
