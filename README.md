# 📚 Library Management System (Java Mini Project)

A modular, Object-Oriented Library Management System built in Java demonstrating core software design and OOP principles: **Abstraction**, **Encapsulation**, **Inheritance**, **Polymorphism**, and **Composition**, alongside robust file I/O persistence and business validation logic.

---

## 🌟 Key Features

- **Polymorphic Catalog Inventory**:
  - 📖 **Books**: Managed with author metadata, standard 14-day loan duration, and ₹5/day overdue penalty.
  - 📰 **Magazines**: Managed with issue number, short 3-day loan duration, and ₹10/day overdue penalty.
  - 🎧 **AudioBooks**: Managed with runtime duration in hours, 7-day loan duration, and tiered overdue fine (₹2/day + ₹25 flat surcharge if overdue > 5 days).
- **Loan & Overdue Fine Rules (`Loanable` Interface)**:
  - Standardized loan contracts enforcing item-specific maximum loan durations.
  - Dynamic fine calculation engine factoring in item type and days overdue.
- **Patron / Member Management**:
  - Member registration and profile tracking (`memberId`, `name`).
  - Strict borrowing limit enforcement (maximum 3 active loans per patron).
  - Dynamic array tracking with left-shifting upon return to maintain loan records.
- **Transaction & Inventory Controller (`Library`)**:
  - **Issue Item**: Validates item availability, member existence, and borrowing limits.
  - **Return Item**: Validates checkout status, resets availability, calculates days overdue, and assesses fines.
  - **Report Lost Item**: Accounts for lost inventory with replacement fee assessment without incorrectly returning it to circulating stock.
- **Data Persistence (`FileManager`)**:
  - Disk persistence via CSV-based `catalog.txt` file storage.
  - Safe resource handling using Java **try-with-resources** (`BufferedReader` and `BufferedWriter`).
  - Seamless catalog state restoration (including item status) on startup.
- **Interactive Console Application (`LibraryApp`)**:
  - Intuitive menu-driven console interface with robust scanner input validation and buffer management.
  - Case-insensitive substring search by title across all item types.

---

## 🏛️ OOP Architecture & Design Patterns

| Paradigm / Principle | Implementation Details |
| :--- | :--- |
| **Abstraction** | `Loanable` interface defines behavior contracts (`getMaxLoanDays()`, `calculateFine()`). `LibraryItem` abstract class defines `getItemType()`. |
| **Encapsulation** | Private instance variables (`id`, `title`, `isIssued`, `borrowedItems`, etc.) guarded by accessors and atomic state transition methods (`issue()`, `returnItem()`, `canBorrow()`). |
| **Inheritance** | `Book`, `Magazine`, and `AudioBook` specialize `LibraryItem`, reusing common identity and lifecycle management logic while overriding specialized metadata and behavior. |
| **Polymorphism** | Heterogeneous item collections (`LibraryItem[]`) resolve dynamic method dispatch at runtime for `displayDetails()`, `getMaxLoanDays()`, and `calculateFine()`. |
| **Composition** | `Library` class implements a "has-a" relationship, owning and managing arrays of `LibraryItem` and `Patron` entities. |

---

## 📁 Project Structure

```text
miniProject/
├── .gitignore               # Excludes compiled binaries (.class), IDE configs, logs, and sensitive data
├── README.md                # Comprehensive project documentation & setup instructions
├── catalog.txt              # Auto-generated CSV persistence file (created at runtime)
└── library/
    ├── AudioBook.java       # Audio media model with runtime duration and tiered fines
    ├── Book.java            # Book model with author metadata and standard loan duration
    ├── FileManager.java     # File I/O persistence engine (save & load catalog via try-with-resources)
    ├── JsonUtil.java        # Zero-dependency JSON serializer & parser for the REST API
    ├── Library.java         # Central system coordinator managing items, patrons, transactions, and fines
    ├── LibraryApp.java      # Main driver with interactive console menu & search capability
    ├── LibraryItem.java     # Abstract base item class implementing Loanable
    ├── LibraryWebServer.java# Built-in Java HttpServer exposing REST APIs and serving web/
    ├── Loanable.java        # Interface defining loan duration and fine calculation contracts
    ├── Magazine.java        # Periodical model with issue numbers and short loan period
    └── Patron.java          # Library member model enforcing borrowing limits (max 3 items)
├── web/
│   ├── index.html           # Localhost web desk UI
│   ├── styles.css           # Editorial desk styling
│   └── app.js               # Client-side state & REST API integration
├── run-localhost.ps1        # PowerShell helper to compile & start http://localhost:8080
├── run-localhost.bat        # Windows batch launcher for localhost mode
└── vercel.json              # Vercel static deployment config (serves web/ as outputDirectory)
```

---

## 🚀 Getting Started

### Prerequisites
- **Java Development Kit (JDK 11 or higher)** (built-in `jdk.httpserver` is included in standard JDKs)
- Terminal / Command Prompt or any Java IDE (VS Code, IntelliJ IDEA, Eclipse)

### Option A: Localhost Web App (`http://localhost:8080`)

Run the helper script from the `JAVA_miniProject-main` folder:

```powershell
.\run-localhost.ps1
```

Or compile and run manually with `javac` / `java`:

```bash
javac -encoding UTF-8 -d out library/*.java
java -cp out miniProject.library.LibraryWebServer 8080
```

Then open **http://localhost:8080** in your browser. State automatically persists to `catalog.txt` and `patrons.txt`.

### Option B: Deploying to Vercel

Vercel serves the static frontend from `web/` using [vercel.json](vercel.json) (`"outputDirectory": "web"`). When hosted statically without the local Java backend, the web UI automatically switches to **Cloud Mode** using browser `localStorage` so catalog items, patrons, loans, fines, and lost-item reports work interactively in the browser.

### Option C: Console Compilation & Execution

#### Option 1: Running from the repository root (`src/`)

1. Navigate to the `src` directory:
   ```bash
   cd src
   ```

2. Compile all library classes:
   ```bash
   javac miniProject/library/*.java
   ```

3. Run the application:
   ```bash
   java miniProject.library.LibraryApp
   ```

#### Option 2: Running from within the `miniProject/` directory

1. Navigate to `miniProject`:
   ```bash
   cd miniProject
   ```

2. Compile the classes:
   ```bash
   javac library/*.java
   ```

3. Run the application (specifying parent directory on classpath):
   ```bash
   java -cp .. miniProject.library.LibraryApp
   ```

---

## 🖥️ Interactive Console Demo

```text
=================================
     LIBRARY MANAGEMENT SYSTEM   
=================================
1. View All Catalog Items
2. Issue an Item
3. Return an Item
4. Search Items by Title Keyword
5. Exit
Enter your choice (1-5): 1

--- Catalog Inventory (4/10) ---
[B101] (Book) "Clean Code" | Loan Period: 14 days | Status: Available | Author: Robert C. Martin
[B102] (Book) "Effective Java" | Loan Period: 14 days | Status: Available | Author: Joshua Bloch
[M201] (Magazine) "Wired Tech Magazine" | Loan Period: 3 days | Status: Available | Issue No: #342
[A301] (AudioBook) "Atomic Habits" | Loan Period: 7 days | Status: Available | Duration: 5.5 hrs
```

---

## 👤 Author

- **Author**: Vanshu ([@Vanshuj](https://github.com/Vanshuj))
- **Email**: [vanshikacvjain@gmail.com](mailto:vanshikacvjain@gmail.com)
- **Repository**: [JAVA_miniProject](https://github.com/Vanshuj/JAVA_miniProject)

---

## 📄 License

This project is open source and available under the [MIT License](https://opensource.org/licenses/MIT).
