package miniProject.library;

public abstract class LibraryItem implements Loanable {
    private String id;
    private String title;
    private boolean isIssued;
    private boolean isLost;

    public LibraryItem(String id, String title) {
        this.id = id;
        this.title = title;
        this.isIssued = false;
        this.isLost = false;
    }

    public String getId() { return id; }
    public String getTitle() { return title; }
    public boolean isIssued() { return isIssued; }
    public boolean isLost() { return isLost; }

    public boolean issue() {
        if (isLost) {
            System.out.println("❌ Error: Item is marked as lost and cannot be issued.");
            return false;
        }
        if (isIssued) {
            System.out.println("❌ Error: Item is already issued.");
            return false;
        }
        this.isIssued = true;
        return true;
    }

    public boolean returnItem() {
        if (isLost) {
            System.out.println("❌ Error: Lost items cannot be returned directly.");
            return false;
        }
        if (!isIssued) {
            System.out.println("❌ Error: Item was not issued.");
            return false;
        }
        this.isIssued = false;
        return true;
    }

    public void markLost() {
        this.isLost = true;
    }

    // Abstract method: every concrete subclass MUST define its own category name
    public abstract String getItemType();

    public void displayDetails() {
        String status = isLost ? "Lost" : (isIssued ? "Issued" : "Available");
        System.out.print("[" + id + "] (" + getItemType() + ") \"" + title +
                "\" | Loan Period: " + getMaxLoanDays() + " days" +
                " | Status: " + status);
    }
}