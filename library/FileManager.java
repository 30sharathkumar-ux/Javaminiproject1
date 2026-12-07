package miniProject.library;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

public class FileManager {
    private static final String FILE_PATH = "catalog.txt";
    private static final String PATRONS_FILE_PATH = "patrons.txt";

    // 1. Write current inventory to disk
    public static void saveCatalog(List<LibraryItem> items) {
        // try-with-resources: automatically flushes and closes file handles
        try (BufferedWriter writer = new BufferedWriter(
                new OutputStreamWriter(new FileOutputStream(FILE_PATH), StandardCharsets.UTF_8))) {
            for (LibraryItem item : items) {
                if (item instanceof Book) {
                    Book b = (Book) item;
                    writer.write(String.join(",",
                            "BOOK",
                            escapeCsv(b.getId()),
                            escapeCsv(b.getTitle()),
                            escapeCsv(b.getAuthor()),
                            String.valueOf(b.isIssued()),
                            String.valueOf(b.isLost())));
                } else if (item instanceof Magazine) {
                    Magazine m = (Magazine) item;
                    writer.write(String.join(",",
                            "MAGAZINE",
                            escapeCsv(m.getId()),
                            escapeCsv(m.getTitle()),
                            String.valueOf(m.getIssueNumber()),
                            String.valueOf(m.isIssued()),
                            String.valueOf(m.isLost())));
                } else if (item instanceof AudioBook) {
                    AudioBook a = (AudioBook) item;
                    writer.write(String.join(",",
                            "AUDIOBOOK",
                            escapeCsv(a.getId()),
                            escapeCsv(a.getTitle()),
                            String.valueOf(a.getDurationHours()),
                            String.valueOf(a.isIssued()),
                            String.valueOf(a.isLost())));
                }
                writer.newLine();
            }
            System.out.println("💾 Catalog successfully persisted to " + FILE_PATH);
        } catch (IOException e) {
            System.out.println("❌ Failed to save catalog: " + e.getMessage());
        }
    }

    // 2. Load catalog from disk on application startup
    public static List<LibraryItem> loadCatalog() {
        List<LibraryItem> items = new ArrayList<>();
        File file = new File(FILE_PATH);

        if (!file.exists()) {
            System.out.println("ℹ️ No existing catalog file found. Starting with a blank or default catalog.");
            return items;
        }

        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(new FileInputStream(file), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.trim().isEmpty()) continue;
                List<String> tokens = parseCsvLine(line);
                if (tokens.size() < 5) continue;

                String type = tokens.get(0).trim();
                String id = tokens.get(1).trim();
                String title = tokens.get(2).trim();
                boolean isIssued = Boolean.parseBoolean(tokens.get(4).trim());
                boolean isLost = tokens.size() >= 6 && Boolean.parseBoolean(tokens.get(5).trim());

                LibraryItem item = null;
                switch (type) {
                    case "BOOK":
                        item = new Book(id, title, tokens.get(3).trim());
                        break;
                    case "MAGAZINE":
                        item = new Magazine(id, title, Integer.parseInt(tokens.get(3).trim()));
                        break;
                    case "AUDIOBOOK":
                        item = new AudioBook(id, title, Double.parseDouble(tokens.get(3).trim()));
                        break;
                }

                if (item != null) {
                    if (isIssued) item.issue(); // Restore issue state
                    if (isLost) item.markLost(); // Restore lost state
                    items.add(item);
                }
            }
            System.out.println("📂 Loaded " + items.size() + " items from " + FILE_PATH);
        } catch (IOException | NumberFormatException e) {
            System.out.println("❌ Error loading catalog file: " + e.getMessage());
        }

        return items;
    }

    // 3. Persist registered patrons and their borrowed item IDs
    public static void savePatrons(List<Patron> patrons) {
        try (BufferedWriter writer = new BufferedWriter(
                new OutputStreamWriter(new FileOutputStream(PATRONS_FILE_PATH), StandardCharsets.UTF_8))) {
            for (Patron patron : patrons) {
                LibraryItem[] borrowed = patron.getBorrowedItems();
                StringBuilder borrowedIds = new StringBuilder();
                for (int i = 0; i < borrowed.length; i++) {
                    if (i > 0) borrowedIds.append(';');
                    borrowedIds.append(borrowed[i].getId());
                }
                writer.write(String.join(",",
                        escapeCsv(patron.getMemberId()),
                        escapeCsv(patron.getName()),
                        escapeCsv(borrowedIds.toString())));
                writer.newLine();
            }
            System.out.println("💾 Patrons successfully persisted to " + PATRONS_FILE_PATH);
        } catch (IOException e) {
            System.out.println("❌ Failed to save patrons: " + e.getMessage());
        }
    }

    // 4. Load patrons and relink borrowed items from the loaded catalog
    public static List<Patron> loadPatrons(Library library) {
        List<Patron> patrons = new ArrayList<>();
        File file = new File(PATRONS_FILE_PATH);
        if (!file.exists()) {
            return patrons;
        }

        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(new FileInputStream(file), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.trim().isEmpty()) continue;
                List<String> tokens = parseCsvLine(line);
                if (tokens.size() < 2) continue;

                String memberId = tokens.get(0).trim();
                String name = tokens.get(1).trim();
                Patron patron = new Patron(memberId, name);

                if (tokens.size() >= 3 && !tokens.get(2).trim().isEmpty()) {
                    String[] itemIds = tokens.get(2).trim().split(";");
                    for (String itemId : itemIds) {
                        String trimmedId = itemId.trim();
                        if (trimmedId.isEmpty()) continue;
                        LibraryItem item = library.findItem(trimmedId);
                        if (item != null && !item.isLost()) {
                            if (!item.isIssued()) {
                                item.issue();
                            }
                            patron.addBorrowedItem(item);
                        }
                    }
                }
                patrons.add(patron);
            }
            System.out.println("📂 Loaded " + patrons.size() + " patrons from " + PATRONS_FILE_PATH);
        } catch (IOException e) {
            System.out.println("❌ Error loading patrons file: " + e.getMessage());
        }
        return patrons;
    }

    public static boolean catalogFileExists() {
        return new File(FILE_PATH).exists();
    }

    public static boolean patronsFileExists() {
        return new File(PATRONS_FILE_PATH).exists();
    }

    private static String escapeCsv(String value) {
        if (value == null) return "";
        String cleaned = value.replace("\r", " ").replace("\n", " ");
        if (cleaned.contains(",") || cleaned.contains("\"")) {
            return "\"" + cleaned.replace("\"", "\"\"") + "\"";
        }
        return cleaned;
    }

    private static List<String> parseCsvLine(String line) {
        List<String> fields = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        boolean inQuotes = false;

        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (inQuotes) {
                if (c == '"') {
                    if (i + 1 < line.length() && line.charAt(i + 1) == '"') {
                        current.append('"');
                        i++;
                    } else {
                        inQuotes = false;
                    }
                } else {
                    current.append(c);
                }
            } else {
                if (c == '"') {
                    inQuotes = true;
                } else if (c == ',') {
                    fields.add(current.toString());
                    current.setLength(0);
                } else {
                    current.append(c);
                }
            }
        }
        fields.add(current.toString());
        return fields;
    }
}