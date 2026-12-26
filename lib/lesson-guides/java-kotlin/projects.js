import { code as c } from '../code.js';

export default {
  'java-cli-project': {
    why: '命令列程式不需要畫面與資料庫，正好用來練習完整的專案結構：解析參數、執行規則、保存資料、回報結果。把這四件事分開後，規則可以直接測試，日後換成網站或其他儲存方式時也不必重寫。\n\n好的命令列工具遵守共同慣例：正常結果寫到標準輸出，錯誤寫到標準錯誤，這樣輸出能安全地交給下一個程式；成功時離開碼為 0，使用方式錯誤為 2，其他失敗為 1，讓腳本與 CI 能判斷。main 只負責呼叫 run 並設定離開碼，run 的輸入輸出由參數傳入，因此測試時不必啟動新的程序。寫入時先寫暫存檔再取代，避免中斷後留下損壞的檔案。資料內容可能包含分隔符號，讀寫時必須跳脫或拒絕。',
    code: c`// src/main/java/academy/tasks/Task.java
package academy.tasks;

public record Task(int id, String title, boolean done) {
    public Task {
        title = title.strip();
        if (id < 1 || title.isEmpty() || title.chars().anyMatch(Character::isISOControl)) {
            throw new IllegalArgumentException("標題不可空白，也不可包含控制字元");
        }
    }

    public Task complete() {
        return new Task(id, title, true);
    }
}
// src/main/java/academy/tasks/TaskList.java
package academy.tasks;

import java.util.ArrayList;
import java.util.List;
import java.util.NoSuchElementException;

public final class TaskList {
    private final List<Task> tasks;

    public TaskList(List<Task> tasks) {
        this.tasks = new ArrayList<>(tasks);
    }

    public Task add(String title) {
        int nextId = tasks.stream().mapToInt(Task::id).max().orElse(0) + 1;
        Task task = new Task(nextId, title, false);
        tasks.add(task);
        return task;
    }

    public Task complete(int id) {
        for (int index = 0; index < tasks.size(); index++) {
            if (tasks.get(index).id() == id) {
                tasks.set(index, tasks.get(index).complete());
                return tasks.get(index);
            }
        }
        throw new NoSuchElementException("找不到任務 " + id);
    }

    public List<Task> all() {
        return List.copyOf(tasks);
    }
}
// src/main/java/academy/tasks/TaskFile.java
package academy.tasks;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.List;

public record TaskFile(Path path) {
    public TaskList load() throws IOException {
        if (Files.notExists(path)) {
            return new TaskList(List.of());
        }
        try (var lines = Files.lines(path)) {
            return new TaskList(lines.map(TaskFile::parse).toList());
        } catch (IllegalArgumentException error) {
            throw new IOException("檔案內容損壞：" + path, error);
        }
    }

    public void save(TaskList list) throws IOException {
        Path folder = path.toAbsolutePath().getParent();
        Path temporary = Files.createTempFile(folder, ".tasks-", null);
        try {
            Files.write(temporary, list.all().stream()
                .map(task -> task.id() + "\t" + (task.done() ? "done" : "open") + "\t" + task.title()).toList());
            Files.move(temporary, path, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } finally {
            Files.deleteIfExists(temporary);
        }
    }

    private static Task parse(String line) {
        String[] fields = line.split("\t", -1);
        if (fields.length != 3 || !(fields[1].equals("done") || fields[1].equals("open"))) {
            throw new IllegalArgumentException("格式錯誤");
        }
        return new Task(Integer.parseInt(fields[0]), fields[2], fields[1].equals("done"));
    }
}
// src/main/java/academy/tasks/Main.java
package academy.tasks;

import java.io.IOException;
import java.io.PrintStream;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.NoSuchElementException;

public final class Main {
    private static final String USAGE = "用法：tasks add <標題> | list [--open] | done <編號>";

    public static void main(String[] args) {
        String file = System.getenv().getOrDefault("TASKS_FILE", "tasks.tsv");
        System.exit(run(args, new TaskFile(Path.of(file)), System.out, System.err));
    }

    static int run(String[] args, TaskFile file, PrintStream out, PrintStream err) {
        try {
            String command = args.length == 0 ? "" : args[0];
            TaskList list = file.load();
            switch (command) {
                case "add" -> {
                    Task task = list.add(String.join(" ", Arrays.copyOfRange(args, 1, args.length)));
                    file.save(list);
                    out.println("已新增 #" + task.id() + " " + task.title());
                }
                case "list" -> {
                    boolean onlyOpen = args.length > 1 && args[1].equals("--open");
                    list.all().stream().filter(task -> !onlyOpen || !task.done())
                        .forEach(task -> out.printf("[%s] %d %s%n", task.done() ? "x" : " ", task.id(), task.title()));
                }
                case "done" -> {
                    if (args.length != 2) {
                        throw new IllegalArgumentException("done 需要一個編號");
                    }
                    Task task = list.complete(Integer.parseInt(args[1]));
                    file.save(list);
                    out.println("已完成 " + task.title());
                }
                default -> throw new IllegalArgumentException("未知的指令 " + command);
            }
            return 0;
        } catch (NumberFormatException error) {
            err.println("編號必須是整數\n" + USAGE);
            return 2;
        } catch (IllegalArgumentException error) {
            err.println(error.getMessage() + "\n" + USAGE);
            return 2;
        } catch (NoSuchElementException | IOException error) {
            err.println(error.getMessage());
            return 1;
        }
    }
}`,
    out: '$ java academy.tasks.Main add 閱讀 Java 文件\n已新增 #1 閱讀 Java 文件\n$ java academy.tasks.Main add 寫測試\n已新增 #2 寫測試\n$ java academy.tasks.Main done 1\n已完成 閱讀 Java 文件\n$ java academy.tasks.Main list\n[x] 1 閱讀 Java 文件\n[ ] 2 寫測試\n$ java academy.tasks.Main list --open\n[ ] 2 寫測試\n$ java academy.tasks.Main done 9; echo "離開碼 $?"\n找不到任務 9\n離開碼 1\n$ java academy.tasks.Main done x; echo "離開碼 $?"\n編號必須是整數\n用法：tasks add <標題> | list [--open] | done <編號>\n離開碼 2\n$ java academy.tasks.Main add; echo "離開碼 $?"\n標題不可空白，也不可包含控制字元\n用法：tasks add <標題> | list [--open] | done <編號>\n離開碼 2\n$ cat -T tasks.tsv\n1^Idone^I閱讀 Java 文件\n2^Iopen^I寫測試',
    walk: ['Task 在建立時檢查標題，禁止控制字元，因此不會破壞以 Tab 分隔的檔案。', 'TaskList 只有規則，不知道檔案與畫面的存在。', 'TaskFile 先寫暫存檔再取代；內容損壞時會停止，不會覆蓋原檔。', 'run 接收輸出目標並回傳離開碼，測試可直接呼叫。', 'NumberFormatException 是 IllegalArgumentException 的子類別，必須先捕捉。', '同時執行兩個指令可能互相覆蓋；需要支援時加上檔案鎖或改用資料庫。'],
    traps: [['在各層直接呼叫 System.exit', '測試會整個中斷。只在 main 呼叫。'], ['把錯誤訊息印到 System.out', '以管線接續時會混入資料。使用 System.err。']],
    task: ['為 TaskList 寫方法 public Task rename(int id, String title)：以迴圈尋找編號，以 new Task 取代並保留 done，找不到則拋出 NoSuchElementException。', c`public Task rename(int id, String title) {
    for (int index = 0; index < tasks.size(); index++) {
        Task old = tasks.get(index);
        if (old.id() == id) {
            Task renamed = new Task(id, title, old.done());
            tasks.set(index, renamed);
            return renamed;
        }
    }
    throw new NoSuchElementException("找不到任務 " + id);
}`, ['old.id() == id', 'new Task(id, title, old.done())', 'tasks.set(index, renamed)', 'throw new NoSuchElementException('], '重用建構子的檢查，不需要另外驗證標題。'],
    taskPre: 'record Task(int id, String title, boolean done) {}', taskIn: 'private final List<Task> tasks = new ArrayList<>();',
    quiz: ['為什麼要把錯誤寫到標準錯誤，而不是標準輸出？', ['顏色不同', '讓正常結果能安全地交給其他程式處理', '速度較快', '避免編碼問題'], 1, '例如 tasks list > result.txt 時，錯誤仍會顯示在畫面。'],
    test: { cases: ['新增、完成後重新讀取，內容應保留。', '沒有檔案時視為空清單；中文與空白標題。', '檔案損壞時應失敗，且原檔案內容不變。'], code: c`package academy.tasks;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class MainTest {
    @TempDir
    Path folder;

    private Path file;
    private final ByteArrayOutputStream out = new ByteArrayOutputStream();
    private final ByteArrayOutputStream err = new ByteArrayOutputStream();

    @BeforeEach
    void chooseFile() {
        file = folder.resolve("tasks.tsv");
    }

    private int run(String... args) {
        out.reset();
        err.reset();
        return Main.run(args, new TaskFile(file), new PrintStream(out, true, StandardCharsets.UTF_8), new PrintStream(err, true, StandardCharsets.UTF_8));
    }

    @Test
    void keepsTasksBetweenRuns() {
        assertEquals(0, run("add", "寫", "測試"));
        assertEquals(0, run("done", "1"));
        assertEquals(0, run("list"));
        assertEquals("[x] 1 寫 測試", out.toString(StandardCharsets.UTF_8).strip());
        assertEquals("", err.toString(StandardCharsets.UTF_8));
    }

    @Test
    void missingFileIsEmptyList() {
        assertEquals(0, run("list"));
        assertEquals("", out.toString(StandardCharsets.UTF_8));
    }

    @Test
    void reportsUsageErrors() {
        assertEquals(2, run());
        assertEquals(2, run("add", " "));
        assertEquals(2, run("done", "x"));
        assertEquals(1, run("done", "1"));
        assertTrue(Files.notExists(file));
    }

    @Test
    void damagedFileIsNotOverwritten() throws IOException {
        Files.writeString(file, "1\tmaybe\tJava\n");
        assertEquals(1, run("add", "new"));
        assertEquals("1\tmaybe\tJava\n", Files.readString(file));
        assertEquals("", out.toString(StandardCharsets.UTF_8));
    }
}`, debug: '測試與實際執行結果不同時，印出檔案的絕對路徑，確認工作目錄。Windows 終端機出現亂碼，先執行 chcp 65001，並以 -Dstdout.encoding=UTF-8 啟動。', quiz: ['為什麼要確認損壞的檔案沒有被覆蓋？', ['節省時間', '使用者仍有機會修復原始資料', '測試編碼', '檢查權限'], 1, '把損壞檔案當成空清單再儲存，就會永久遺失資料。'] }
  },
  'java-library-project': {
    why: '類庫與應用程式最大的差別，是你無法控制誰在使用，也很難收回已公開的東西。因此公開的類別與方法要盡量少，內部細節以 package-private 或模組隱藏；每個公開方法都以 Javadoc 說明參數、回傳值、例外，以及能否由多個執行緒同時使用。\n\n本專案製作限流器（token bucket）：容量代表可瞬間使用的次數，權杖依固定速度補充。時間由外部傳入，測試就能精確控制，不必真的等待。版本遵守語意化版本：修正為 patch、相容的新增為 minor、不相容的改變為 major；移除前先標示 @Deprecated 並說明替代方法。類庫不應自行設定紀錄系統、呼叫 System.exit，或帶入大量相依套件。發布時附上原始碼與 Javadoc。',
    raw: true,
    code: c`// src/main/java/module-info.java
/** 輕量限流工具。 */
module academy.limits {
    exports academy.limits;
}
// src/main/java/academy/limits/RateLimiter.java
package academy.limits;

import java.time.Duration;
import java.util.Objects;
import java.util.function.LongSupplier;

/**
 * 以 token bucket 限制呼叫頻率。可由多個執行緒同時使用。
 *
 * <pre>{@code
 * var limiter = RateLimiter.of(5, Duration.ofSeconds(1));
 * if (!limiter.tryAcquire()) {
 *     return tooManyRequests(limiter.retryAfter());
 * }
 * }</pre>
 *
 * @since 1.0
 */
public final class RateLimiter {
    private final long capacity;
    private final long nanosPerToken;
    private final LongSupplier nanoTime;
    private long tokens;
    private long lastRefill;

    private RateLimiter(long capacity, long nanosPerToken, LongSupplier nanoTime) {
        this.capacity = capacity;
        this.nanosPerToken = nanosPerToken;
        this.nanoTime = nanoTime;
        this.tokens = capacity;
        this.lastRefill = nanoTime.getAsLong();
    }

    /**
     * 建立限流器，初始時可立即使用全部次數。
     *
     * @param permits 每個期間允許的次數，必須大於 0
     * @param period 期間長度，除以次數後至少須為 1 奈秒
     * @return 新的限流器
     * @throws IllegalArgumentException 次數或期間不合法時
     */
    public static RateLimiter of(int permits, Duration period) {
        return of(permits, period, System::nanoTime);
    }

    /** 供測試使用的版本，只在同一個 package 內可見。 */
    static RateLimiter of(int permits, Duration period, LongSupplier nanoTime) {
        Objects.requireNonNull(period, "period");
        if (permits <= 0 || period.isNegative() || period.toNanos() < permits) {
            throw new IllegalArgumentException("permits and period must be positive");
        }
        return new RateLimiter(permits, period.toNanos() / permits, nanoTime);
    }

    /**
     * 嘗試使用一次，不會等待。
     *
     * @return 仍有次數時為 {@code true}
     */
    public synchronized boolean tryAcquire() {
        refill();
        if (tokens == 0) {
            return false;
        }
        tokens--;
        return true;
    }

    /**
     * 查詢還要多久才能再次使用。
     *
     * @return 等待時間；可立即使用時為 {@link Duration#ZERO}
     */
    public synchronized Duration retryAfter() {
        refill();
        return tokens > 0 ? Duration.ZERO : Duration.ofNanos(nanosPerToken - (nanoTime.getAsLong() - lastRefill));
    }

    private void refill() {
        long now = nanoTime.getAsLong();
        long added = (now - lastRefill) / nanosPerToken;
        if (added > 0) {
            tokens = Math.min(capacity, tokens + added);
            lastRefill += added * nanosPerToken;
        }
    }
}
// example/Example.java
import academy.limits.RateLimiter;
import java.time.Duration;
import java.util.stream.IntStream;

class Example {
    public static void main(String[] args) {
        var limiter = RateLimiter.of(3, Duration.ofHours(1));
        System.out.println(IntStream.range(0, 5).mapToObj(index -> limiter.tryAcquire()).toList());
        System.out.println(limiter.retryAfter().toMinutes() + " 分鐘後可再使用");
    }
}`,
    out: '$ javac -Xlint:all -encoding UTF-8 -d build $(find src/main -name "*.java")\n$ jar --create --file limits-1.0.0.jar --module-version 1.0.0 -C build .\n$ jar --describe-module --file limits-1.0.0.jar | tail -n +2\nexports academy.limits\nrequires java.base mandated\n$ javadoc -quiet -Xdoclint:all -Werror -encoding UTF-8 -d docs $(find src/main -name "*.java") && ls docs/index.html\ndocs/index.html\n$ java -Dstdout.encoding=UTF-8 -cp limits-1.0.0.jar example/Example.java\n[true, true, true, false, false]\n19 分鐘後可再使用',
    walk: ['公開的只有 of、tryAcquire 與 retryAfter，內部演算法可自由更換。', '可指定時間來源的 of 是 package-private，只供測試使用。', '以整數奈秒計算，不會累積小數誤差；lastRefill 只前進完整的權杖時間。', '-Xdoclint:all 與 -Werror 確保每個公開項目都有正確說明。', '使用 nanoTime 而非目前時間，不受系統校時影響。', '發布到 Maven Central 需要簽章、原始碼與 Javadoc 檔案，可使用 maven-publish 與 signing 外掛。'],
    traps: [['公開可變的欄位或內部集合', '日後無法改變實作。只公開方法，並回傳副本。'], ['在 minor 版本改變既有方法行為', '使用者更新後會失敗。保留舊行為，新增方法或提高 major。']],
    task: ['寫 Javadoc 與方法：public static int requirePositive(int value, String name)，value 小於等於 0 時拋出 IllegalArgumentException，否則回傳 value。需包含 @param、@return、@throws。', c`/**
 * 確認數值大於 0。
 *
 * @param value 要檢查的數值
 * @param name 參數名稱，用於錯誤訊息
 * @return 原本的數值
 * @throws IllegalArgumentException 數值不大於 0 時
 */
public static int requirePositive(int value, String name) {
    if (value <= 0) {
        throw new IllegalArgumentException(name + " must be positive");
    }
    return value;
}`, ['@param value', '@param name', '@return', '@throws IllegalArgumentException', 'value <= 0', 'return value;'], 'Javadoc 放在方法正上方，以 /** 開頭。'],
    starter: '// TODO：在方法前加上 Javadoc（@param、@return、@throws）\npublic static int requirePositive(int value, String name) {\n    // TODO：在這裡完成\n}',
    quiz: ['移除一個已公開的方法，應如何處理？', ['直接在 patch 版本移除', '先標示 @Deprecated 並說明替代方法，再於下一個 major 版本移除', '改成回傳 null', '只改文件'], 1, '讓使用者有時間調整。'],
    test: { cases: ['初始次數用完後應拒絕，時間到後恢復。', '補充不可超過容量；差 1 奈秒仍不可使用。', '同時大量呼叫時不可超過容量；不合法設定應拒絕。'], code: c`package academy.limits;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class RateLimiterTest {
    private final AtomicLong now = new AtomicLong(-50);
    private final RateLimiter limiter = RateLimiter.of(2, Duration.ofNanos(200), now::get);

    private int acquireAll() {
        int count = 0;
        while (limiter.tryAcquire()) {
            count++;
        }
        return count;
    }

    @Test
    void refillsAfterEnoughTime() {
        assertEquals(2, acquireAll());
        assertEquals(Duration.ofNanos(100), limiter.retryAfter());
        now.addAndGet(99);
        assertFalse(limiter.tryAcquire());
        assertEquals(Duration.ofNanos(1), limiter.retryAfter());
        now.addAndGet(1);
        assertEquals(Duration.ZERO, limiter.retryAfter());
        assertTrue(limiter.tryAcquire());
    }

    @Test
    void neverExceedsCapacity() {
        now.addAndGet(1_000_000);
        assertEquals(2, acquireAll());
    }

    @Test
    void isSafeForConcurrentUse() {
        var accepted = new AtomicInteger();
        var shared = RateLimiter.of(100, Duration.ofHours(1), () -> 0);
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int task = 0; task < 1_000; task++) {
                pool.submit(() -> shared.tryAcquire() ? accepted.incrementAndGet() : 0);
            }
        }
        assertEquals(100, accepted.get());
    }

    @ParameterizedTest
    @CsvSource({"0, PT1S", "-1, PT1S", "1, PT0S", "1, PT-1S"})
    void rejectsInvalidSettings(int permits, Duration period) {
        assertThrows(IllegalArgumentException.class, () -> RateLimiter.of(permits, period));
    }
}`, debug: '限流結果不符時，以固定的時間來源重現，逐步印出 tokens 與 lastRefill。使用者回報「找不到類別」時，檢查 jar 內容（jar tf）與模組的 exports。', quiz: ['為什麼測試不使用 Thread.sleep？', ['sleep 不準確又讓測試變慢，注入時間即可精確控制', 'JUnit 禁止', '會產生例外', '無法編譯'], 0, '忙碌的電腦上，sleep 可能比預期久很多。'] }
  },
  'project-cli': {
    why: '匯入外部資料是常見工作，困難在於資料一定會有問題：欄位缺少、格式錯誤、重複、檔案過大，或匯入到一半中斷。可靠的作法是逐行讀取，每列獨立驗證並記錄行號，正確的批次寫入，錯誤的輸出成報告供修正後重新匯入。\n\n重複執行必須安全：以自然鍵（例如課程代碼）新增或更新，執行兩次的結果與一次相同。--dry-run 先檢查而不寫入。每批使用一個交易，兼顧速度與可恢復性；若業務要求全有或全無，則整個檔案使用同一個交易。錯誤比例過高通常代表檔案格式錯了，應停止而不是寫入少數剛好正確的資料。最後輸出統計，並以離開碼讓排程系統得知結果。CSV 有引號與換行規則，正式專案使用 Commons CSV 等套件解析。',
    code: c`// src/main/java/academy/imports/CourseRow.java
package academy.imports;

import java.util.ArrayList;
import java.util.List;

public record CourseRow(String code, String title, int hours) {
    public sealed interface Result permits Valid, Invalid {
    }

    public record Valid(CourseRow row) implements Result {
    }

    public record Invalid(long line, List<String> errors) implements Result {
    }

    public static Result parse(long line, String text) {
        String[] fields = text.split(",", -1);
        if (fields.length != 3) {
            return new Invalid(line, List.of("應有 3 個欄位，實際為 " + fields.length));
        }
        List<String> errors = new ArrayList<>();
        String code = fields[0].strip();
        String title = fields[1].strip();
        String hours = fields[2].strip();
        if (!code.matches("[A-Z]\\d{2}")) {
            errors.add("代碼格式錯誤");
        }
        if (title.isEmpty() || title.length() > 50) {
            errors.add("標題須為 1 到 50 字");
        }
        if (!hours.matches("[1-9]\\d{0,2}")) {
            errors.add("時數須為 1 到 999");
        }
        return errors.isEmpty() ? new Valid(new CourseRow(code, title, Integer.parseInt(hours))) : new Invalid(line, errors);
    }
}
// src/main/java/academy/imports/Importer.java
package academy.imports;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.PrintWriter;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public final class Importer {
    public record Summary(int saved, int rejected) {
    }

    private static final int BATCH = 500;
    private final Connection connection;
    private final boolean dryRun;

    public Importer(Connection connection, boolean dryRun) {
        this.connection = connection;
        this.dryRun = dryRun;
    }

    public Summary run(BufferedReader input, PrintWriter report) throws IOException, SQLException {
        String header = input.readLine();
        if (header == null || !header.replace("\uFEFF", "").equals("code,title,hours")) {
            throw new IOException("標題列須為 code,title,hours");
        }
        Map<String, Long> seen = new HashMap<>();
        List<CourseRow> batch = new ArrayList<>();
        int saved = 0;
        int rejected = 0;
        long line = 1;
        for (String text = input.readLine(); text != null; text = input.readLine()) {
            line++;
            if (text.isBlank()) {
                continue;
            }
            CourseRow.Result result = CourseRow.parse(line, text);
            if (result instanceof CourseRow.Valid(CourseRow row)) {
                Long first = seen.putIfAbsent(row.code(), line);
                if (first != null) {
                    result = new CourseRow.Invalid(line, List.of("代碼與第 " + first + " 行重複"));
                }
            }
            switch (result) {
                case CourseRow.Valid(CourseRow row) -> {
                    batch.add(row);
                    saved++;
                }
                case CourseRow.Invalid(long at, List<String> errors) -> {
                    report.println("第 " + at + " 行：" + String.join("、", errors));
                    rejected++;
                }
            }
            if (batch.size() == BATCH) {
                save(batch);
            }
        }
        save(batch);
        return new Summary(saved, rejected);
    }

    private void save(List<CourseRow> batch) throws SQLException {
        if (!dryRun && !batch.isEmpty()) {
            connection.setAutoCommit(false);
            // MERGE 依主鍵新增或更新；PostgreSQL 可用 INSERT … ON CONFLICT DO UPDATE
            try (var statement = connection.prepareStatement("MERGE INTO courses (code, title, hours) KEY (code) VALUES (?, ?, ?)")) {
                for (CourseRow row : batch) {
                    statement.setString(1, row.code());
                    statement.setString(2, row.title());
                    statement.setInt(3, row.hours());
                    statement.addBatch();
                }
                statement.executeBatch();
                connection.commit();
            } catch (SQLException error) {
                connection.rollback();
                throw error;
            } finally {
                connection.setAutoCommit(true);
            }
        }
        batch.clear();
    }
}
// src/main/java/academy/imports/Main.java
package academy.imports;

import java.io.IOException;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.List;

public final class Main {
    public static void main(String[] args) {
        System.exit(run(Arrays.asList(args)));
    }

    private static int run(List<String> args) {
        boolean dryRun = args.contains("--dry-run");
        List<String> files = args.stream().filter(arg -> !arg.startsWith("--")).toList();
        if (files.size() != 1) {
            System.err.println("用法：import [--dry-run] courses.csv");
            return 2;
        }
        String url = System.getenv().getOrDefault("DATABASE_URL", "jdbc:h2:./academy");
        try (var connection = DriverManager.getConnection(url);
             var input = Files.newBufferedReader(Path.of(files.get(0)));
             var report = new PrintWriter("errors.txt", StandardCharsets.UTF_8)) {
            try (var statement = connection.createStatement()) {
                statement.execute("CREATE TABLE IF NOT EXISTS courses (code CHAR(3) PRIMARY KEY, title VARCHAR(50) NOT NULL, hours INT NOT NULL)");
            }
            var summary = new Importer(connection, dryRun).run(input, report);
            System.out.println((dryRun ? "檢查完成：可匯入 " : "匯入 ") + summary.saved() + " 筆，錯誤 " + summary.rejected() + " 筆");
            try (var statement = connection.createStatement(); var rows = statement.executeQuery("SELECT COUNT(*), SUM(hours) FROM courses")) {
                rows.next();
                System.out.println("資料庫共 " + rows.getInt(1) + " 筆，總時數 " + rows.getInt(2));
            }
            return summary.rejected() == 0 ? 0 : 1;
        } catch (IOException | SQLException error) {
            System.err.println("匯入失敗：" + error.getMessage());
            return 1;
        }
    }
}
# courses.csv
code,title,hours
J01,Java,40
K01,Kotlin,30
j2,,0
J01,Java 重複,10
G01,Go
# fixed.csv
code,title,hours
J01,Java,45
K01,Kotlin,30
G01,Go,20
# wrong.csv
title,code
Java,J01`,
    out: '$ java academy.imports.Main --dry-run courses.csv; echo "離開碼 $?"\n檢查完成：可匯入 2 筆，錯誤 3 筆\n資料庫共 0 筆，總時數 0\n離開碼 1\n$ cat errors.txt\n第 4 行：代碼格式錯誤、標題須為 1 到 50 字、時數須為 1 到 999\n第 5 行：代碼與第 2 行重複\n第 6 行：應有 3 個欄位，實際為 2\n$ java academy.imports.Main courses.csv\n匯入 2 筆，錯誤 3 筆\n資料庫共 2 筆，總時數 70\n$ java academy.imports.Main fixed.csv; echo "離開碼 $?"\n匯入 3 筆，錯誤 0 筆\n資料庫共 3 筆，總時數 95\n離開碼 0\n$ java academy.imports.Main fixed.csv\n匯入 3 筆，錯誤 0 筆\n資料庫共 3 筆，總時數 95\n$ java academy.imports.Main wrong.csv; echo "離開碼 $?"\n匯入失敗：標題列須為 code,title,hours\n離開碼 1',
    walk: ['一列的多個錯誤一次列出，並附上原始檔案的行號。', 'Result 是 sealed，switch 必須處理合法與不合法兩種情況。', '每 500 筆寫入一次並清空，檔案再大也不會耗盡記憶體；seen 只保存代碼。', '修正後重新匯入，J01 被更新為 45 小時，再執行一次結果不變。', '標題列不符時立即停止，避免把錯誤檔案寫入。', '開頭的 BOM 常由 Excel 產生，比對前先移除。'],
    traps: [['以 split(",") 解析含有引號的 CSV', '"Java, 入門" 會被切開。使用 CSV 套件。'], ['遇到第一個錯誤就停止', '使用者要反覆執行多次。收集全部錯誤後一次回報。']],
    task: ['寫方法 static boolean tooManyErrors(int saved, int rejected)：總數至少 10 筆，且錯誤超過總數的 20% 時回傳 true；以整數運算比較。', c`static boolean tooManyErrors(int saved, int rejected) {
    int total = saved + rejected;
    return total >= 10 && rejected * 100L > total * 20L;
}`, ['saved + rejected', 'total >= 10', 'rejected * 100L > total * 20L'], '交叉相乘可避免小數誤差。'],
    quiz: ['為什麼使用 MERGE 而不是 INSERT？', ['語法較短', '重新執行時更新既有資料，不會重複或失敗', '不需要主鍵', '不需要交易'], 1, '這讓匯入具有冪等性。'],
    test: { cases: ['合法資料應全部寫入，重跑結果相同。', '超過一個批次的資料、空白行與 BOM。', '寫入失敗時，該批次必須完整還原。'], code: c`package academy.imports;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.PrintWriter;
import java.io.StringReader;
import java.io.StringWriter;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ImporterTest {
    private Connection connection;
    private final StringWriter report = new StringWriter();

    @BeforeEach
    void createTable() throws SQLException {
        connection = DriverManager.getConnection("jdbc:h2:mem:");
        execute("CREATE TABLE courses (code CHAR(3) PRIMARY KEY, title VARCHAR(50) NOT NULL, hours INT NOT NULL CHECK (hours < 900))");
    }

    @AfterEach
    void close() throws SQLException {
        connection.close();
    }

    private void execute(String sql) throws SQLException {
        try (var statement = connection.createStatement()) {
            statement.execute(sql);
        }
    }

    private int count() throws SQLException {
        try (var statement = connection.createStatement(); var rows = statement.executeQuery("SELECT COUNT(*) FROM courses")) {
            rows.next();
            return rows.getInt(1);
        }
    }

    private Importer.Summary run(String body, boolean dryRun) throws IOException, SQLException {
        var input = new BufferedReader(new StringReader("\uFEFFcode,title,hours\n" + body));
        return new Importer(connection, dryRun).run(input, new PrintWriter(report, true));
    }

    @Test
    void canRunTwice() throws Exception {
        String body = "J01,Java,40\n\nK01,Kotlin,30\n";
        assertEquals(new Importer.Summary(2, 0), run(body, false));
        assertEquals(new Importer.Summary(2, 0), run(body, false));
        assertEquals(2, count());
    }

    @Test
    void handlesSeveralBatches() throws Exception {
        String body = IntStream.range(0, 1200).mapToObj(i -> "%c%02d,T,1".formatted('A' + i / 100, i % 100)).collect(Collectors.joining("\n"));
        assertEquals(new Importer.Summary(1200, 0), run(body, false));
        assertEquals(1200, count());
    }

    @Test
    void reportsRowsAndDryRunWritesNothing() throws Exception {
        assertEquals(new Importer.Summary(1, 2), run("J01,Java,40\nJ01,Again,1\nx,,0\n", true));
        assertEquals(0, count());
        assertEquals("第 3 行：代碼與第 2 行重複\n第 4 行：代碼格式錯誤、標題須為 1 到 50 字、時數須為 1 到 999", report.toString().strip().replace("\r", ""));
    }

    @Test
    void failedBatchIsRolledBack() throws Exception {
        assertThrows(SQLException.class, () -> run("J01,Java,40\nK01,Kotlin,950\n", false));
        assertEquals(0, count());
    }
}`, debug: '某些列總是失敗時，以 cat -A 查看原始內容，常見原因是全形逗號、Tab 或不同換行。匯入越來越慢時，檢查是否每筆都提交，或缺少主鍵索引。', quiz: ['為什麼要測試 1200 筆資料？', ['檢查速度', '跨越 500 筆的批次界線，能發現遺漏最後一批等錯誤', '測試中文', '避免重複'], 1, '最後不足 500 筆的資料最容易忘記寫入。'] }
  },
  'project-android': {
    why: 'Android 的畫面隨時可能被重建：旋轉螢幕、切換深色模式或系統回收記憶體。因此狀態放在 ViewModel，畫面只負責顯示。資料流是單向的：Repository 提供資料，ViewModel 組合成一個不可變的 UiState，Compose 依狀態繪製，使用者操作再以方法呼叫送回 ViewModel。\n\n手機常常沒有網路，所以採離線優先：畫面永遠顯示本機資料，更新時由網路取得後寫入本機，畫面自動跟著改變；失敗時保留舊資料並顯示提示。本範例以檔案保存，正式專案使用 Room 儲存結構化資料、DataStore 儲存設定、WorkManager 執行背景同步。收集狀態使用 collectAsStateWithLifecycle，畫面不可見時會停止。列表項目要指定 key，並為圖示與控制項提供無障礙說明。權杖不可寫在程式或一般檔案中。',
    code: c`// app/src/main/java/academy/Data.kt
package academy

import java.io.File
import java.io.IOException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

data class Lesson(val id: Int, val title: String, val done: Boolean = false)

interface LessonApi {
    @Throws(IOException::class)
    suspend fun fetch(): List<Lesson>
}

interface LessonRepository {
    val lessons: Flow<List<Lesson>>
    suspend fun refresh()
    suspend fun setDone(id: Int, done: Boolean)
}

class OfflineLessonRepository(
    private val file: File, private val api: LessonApi, private val io: CoroutineDispatcher = Dispatchers.IO,
) : LessonRepository {
    private val state = MutableStateFlow<List<Lesson>>(emptyList())
    private val lock = Mutex()
    private var loaded = false
    override val lessons = state.asStateFlow()

    /** 完成紀錄只存在本機，更新課程時必須保留。 */
    override suspend fun refresh() {
        change { it }
        val remote = api.fetch()
        change { local ->
            val finished = local.filter { it.done }.mapTo(HashSet()) { it.id }
            remote.map { it.copy(done = it.id in finished) }
        }
    }

    override suspend fun setDone(id: Int, done: Boolean) =
        change { local -> local.map { if (it.id == id) it.copy(done = done) else it } }

    private suspend fun change(transform: (List<Lesson>) -> List<Lesson>) = lock.withLock {
        withContext(io) {
            val current = if (loaded) state.value else read()
            loaded = true
            val next = transform(current)
            if (next != current) write(next)
            state.value = next
        }
    }

    private fun read(): List<Lesson> = if (!file.exists()) emptyList() else file.readLines().map { line ->
        val (id, done, title) = line.split("\t", limit = 3)
        Lesson(id.toInt(), title, done.toBooleanStrict())
    }

    private fun write(lessons: List<Lesson>) {
        val temporary = File(file.path + ".tmp")
        temporary.writeText(lessons.joinToString("") { "§{it.id}\t§{it.done}\t§{it.title}\n" })
        if (!temporary.renameTo(file)) throw IOException("無法寫入 $file")
    }
}
// app/src/main/java/academy/LessonsViewModel.kt
package academy

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.io.IOException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class LessonsUiState(
    val lessons: List<Lesson> = emptyList(), val query: String = "", val refreshing: Boolean = false, val message: String? = null,
) {
    val visible: List<Lesson> get() = lessons.filter { it.title.contains(query.trim(), ignoreCase = true) }
    val progress: Float get() = if (lessons.isEmpty()) 0f else lessons.count { it.done }.toFloat() / lessons.size
}

class LessonsViewModel(
    private val repository: LessonRepository,
    scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
) : ViewModel(scope) {
    private val local = MutableStateFlow(LessonsUiState())

    val state: StateFlow<LessonsUiState> = combine(repository.lessons, local) { lessons, local -> local.copy(lessons = lessons) }
        .stateIn(viewModelScope, SharingStarted.Eagerly, LessonsUiState())

    init {
        refresh()
    }

    fun refresh() {
        if (local.value.refreshing) return
        local.update { it.copy(refreshing = true, message = null) }
        viewModelScope.launch {
            val message = try {
                repository.refresh()
                null
            } catch (_: IOException) {
                "無法更新，顯示已儲存的課程"
            }
            local.update { it.copy(refreshing = false, message = message) }
        }
    }

    fun search(text: String) = local.update { it.copy(query = text) }

    fun setDone(id: Int, done: Boolean) {
        viewModelScope.launch { repository.setDone(id, done) }
    }
}
// app/src/main/java/academy/LessonsScreen.kt
package academy

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle

@Composable
fun LessonsRoute(viewModel: LessonsViewModel) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    LessonsScreen(state, viewModel::search, viewModel::setDone, viewModel::refresh)
}

@Composable
fun LessonsScreen(state: LessonsUiState, onSearch: (String) -> Unit, onDone: (Int, Boolean) -> Unit, onRefresh: () -> Unit) {
    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("完成 §{(state.progress * 100).toInt()}%")
        OutlinedTextField(state.query, onSearch, Modifier.fillMaxWidth(), label = { Text("搜尋課程") }, singleLine = true)
        state.message?.let { Text(it) }
        Button(onRefresh, enabled = !state.refreshing) { Text(if (state.refreshing) "更新中…" else "重新整理") }
        LazyColumn {
            items(state.visible, key = { it.id }) { lesson ->
                Row(
                    Modifier.fillMaxWidth()
                        .toggleable(lesson.done, role = Role.Checkbox, onValueChange = { onDone(lesson.id, it) })
                        .padding(vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Checkbox(checked = lesson.done, onCheckedChange = null)
                    Text(lesson.title, Modifier.padding(start = 12.dp))
                }
            }
        }
    }
}
// tools/src/main/kotlin/academy/Demo.kt
package academy

import java.io.File
import java.io.IOException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers

/** 不需要模擬器，就能確認資料與狀態的流程。 */
fun main() {
    val file = File.createTempFile("lessons", ".tsv").apply { delete() }
    var online = true
    val api = object : LessonApi {
        override suspend fun fetch() =
            if (online) listOf(Lesson(1, "Kotlin 語法"), Lesson(2, "Coroutine")) else throw IOException("沒有網路")
    }

    fun open() = LessonsViewModel(OfflineLessonRepository(file, api, Dispatchers.Unconfined), CoroutineScope(Dispatchers.Unconfined))

    val first = open()
    first.setDone(1, true)
    println(first.state.value.lessons)

    online = false
    val offline = open()
    println("離線：§{offline.state.value.lessons.size} 課，§{offline.state.value.message}，完成 §{offline.state.value.progress}")
    online = true
    offline.refresh()
    offline.search(" corou ")
    println("恢復連線：§{offline.state.value.visible}，訊息 §{offline.state.value.message}")
    println(offline.state.value.lessons.first())
    file.delete()
}`,
    out: '$ java -Dstdout.encoding=UTF-8 academy.DemoKt\n[Lesson(id=1, title=Kotlin 語法, done=true), Lesson(id=2, title=Coroutine, done=false)]\n離線：2 課，無法更新，顯示已儲存的課程，完成 0.5\n恢復連線：[Lesson(id=2, title=Coroutine, done=false)]，訊息 null\nLesson(id=1, title=Kotlin 語法, done=true)',
    walk: ['先讀取本機資料，再向網路更新，因此離線時仍有內容。', '更新課程時保留完成紀錄，不會被網路資料覆蓋。', '畫面所需的資料都在 LessonsUiState；篩選與進度由它計算，不另外保存。', 'LessonsScreen 只接收狀態與函式，可用 @Preview 顯示，也容易測試。', '整列都能點選，並宣告為核取方塊，方便操作與螢幕閱讀器。', 'Activity 中以 viewModel 工廠建立 LessonsViewModel，檔案放在 filesDir；網址以 Retrofit 或 Ktor 實作 LessonApi。', 'Demo 在電腦上執行真正的資料與狀態程式，畫面則需在 Android Studio 執行。'],
    traps: [['在 Composable 函式中直接呼叫網路', '每次重繪都會執行。由 ViewModel 處理，畫面只讀取狀態。'], ['把 Activity 或 Context 存進 ViewModel', '畫面重建後無法回收而洩漏記憶體。使用 application context，或只傳入需要的物件。']],
    task: ['寫 @Composable fun ProgressLabel(done: Int, total: Int)：以 Text 顯示 "done / total"，total 為 0 時顯示 "尚無課程"。', c`@Composable
fun ProgressLabel(done: Int, total: Int) {
    Text(if (total == 0) "尚無課程" else "$done / $total")
}`, ['@Composable', 'fun ProgressLabel(done: Int, total: Int)', 'total == 0', 'Text('], 'if 可直接當成 Text 的參數。'],
    taskNoRun: true,
    quiz: ['為什麼狀態要放在 ViewModel，而不是 Activity 的變數？', ['Activity 不能有變數', '旋轉螢幕會重建 Activity，ViewModel 則會保留', '速度較快', '可以使用網路'], 1, '系統回收整個程序時，還需要本機儲存或 SavedStateHandle。'],
    test: { cases: ['更新成功應顯示課程並清除訊息。', '搜尋忽略大小寫與前後空白；更新中不可重複送出。', '網路失敗時應保留原有課程並顯示訊息。'], code: c`package academy

import java.io.IOException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

@OptIn(ExperimentalCoroutinesApi::class)
class LessonsViewModelTest {
    class FakeRepository : LessonRepository {
        override val lessons = MutableStateFlow(listOf(Lesson(1, "Kotlin"), Lesson(2, "Compose")))
        var next = CompletableDeferred<List<Lesson>>()
        var calls = 0

        override suspend fun refresh() {
            calls++
            lessons.value = next.await()
        }

        override suspend fun setDone(id: Int, done: Boolean) {
            lessons.value = lessons.value.map { if (it.id == id) it.copy(done = done) else it }
        }
    }

    private val repository = FakeRepository()

    @Test
    fun successfulRefreshShowsNewLessons() = runTest(UnconfinedTestDispatcher()) {
        val viewModel = LessonsViewModel(repository, backgroundScope)
        assertTrue(viewModel.state.value.refreshing)
        viewModel.refresh()
        assertEquals(1, repository.calls)
        repository.next.complete(listOf(Lesson(3, "Flow")))
        assertEquals(LessonsUiState(listOf(Lesson(3, "Flow"))), viewModel.state.value)
    }

    @Test
    fun failureKeepsSavedLessons() = runTest(UnconfinedTestDispatcher()) {
        val viewModel = LessonsViewModel(repository, backgroundScope)
        repository.next.completeExceptionally(IOException("offline"))
        assertEquals(2, viewModel.state.value.lessons.size)
        assertEquals("無法更新，顯示已儲存的課程", viewModel.state.value.message)

        repository.next = CompletableDeferred(listOf(Lesson(1, "Kotlin")))
        viewModel.refresh()
        assertNull(viewModel.state.value.message)
    }

    @Test
    fun searchAndProgress() = runTest(UnconfinedTestDispatcher()) {
        val viewModel = LessonsViewModel(repository, backgroundScope)
        viewModel.search(" COMP ")
        viewModel.setDone(1, true)
        assertEquals(listOf("Compose"), viewModel.state.value.visible.map { it.title })
        assertEquals(0.5f, viewModel.state.value.progress)
        assertEquals(0f, LessonsUiState().progress)
    }
}`, debug: '畫面沒有更新時，確認狀態是新的物件，而不是修改原本的清單。畫面卡頓使用 Layout Inspector 查看重組次數。測試出現「Main dispatcher」錯誤，表示使用了 Dispatchers.Main，需傳入測試用的 scope。', quiz: ['為什麼 ViewModel 的測試不需要模擬器？', ['模擬器太慢，所以略過畫面', 'ViewModel 只依賴介面與協程，可在一般 JVM 執行', '使用了反射', '測試會自動建立手機'], 1, '把邏輯與 Android 元件分開，大部分行為都能快速測試。'] }
  },
  'project-spring-api': {
    why: '本專案把後端課程內容組合成完整的 API：以 Kotlin 撰寫 Spring Boot，資料存入關聯式資料庫，具備登入、輸入驗證、統一錯誤格式與測試。重點不在功能數量，而在每個請求都經過相同步驟：確認身分、檢查輸入、檢查權限、在交易中執行規則、回傳明確結果。\n\n名額限制是最容易出錯的地方：先查詢再寫入，同時送出的請求都會看到還有名額。因此以單一條件 UPDATE 扣除，並以唯一鍵阻止重複報名，由資料庫保證正確。Kotlin 搭配 Spring 需要兩個編譯外掛：plugin.spring 讓標註的類別可被繼承，否則交易代理無法建立；plugin.jpa 為 Entity 產生無參數建構子。Entity 使用一般類別，不使用 data class。正式環境改用 PostgreSQL，並以 Testcontainers 在測試中啟動相同的資料庫。',
    code: c`// build.gradle.kts
plugins {
    kotlin("jvm") version "2.4.21"
    kotlin("plugin.spring") version "2.4.21"
    kotlin("plugin.jpa") version "2.4.21"
    id("org.springframework.boot") version "4.2.1"
}

kotlin {
    jvmToolchain(21)
    compilerOptions { freeCompilerArgs.add("-Xjsr305=strict") }
}

dependencies {
    implementation(platform(org.springframework.boot.gradle.plugin.SpringBootPlugin.BOM_COORDINATES))
    implementation("org.springframework.boot:spring-boot-starter-webmvc")
    implementation("org.springframework.boot:spring-boot-starter-validation")
    implementation("org.springframework.boot:spring-boot-starter-data-jpa")
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("tools.jackson.module:jackson-module-kotlin")
    implementation("org.jetbrains.kotlin:kotlin-reflect")
    runtimeOnly("com.h2database:h2")
}
// src/main/kotlin/academy/Application.kt
package academy

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.runApplication

@SpringBootApplication
class Application

fun main(args: Array<String>) {
    runApplication<Application>(*args)
}
// src/main/kotlin/academy/Model.kt
package academy

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table
import jakarta.persistence.UniqueConstraint
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Modifying
import org.springframework.data.jpa.repository.Query

@Entity
@Table(name = "courses")
class Course(
    @Column(nullable = false, length = 50) var title: String,
    @Column(nullable = false) var seats: Int,
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) val id: Long = 0,
)

@Entity
@Table(name = "enrollments", uniqueConstraints = [UniqueConstraint(columnNames = ["course_id", "student"])])
class Enrollment(
    @Column(name = "course_id", nullable = false) val courseId: Long,
    @Column(nullable = false, length = 50) val student: String,
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) val id: Long = 0,
)

interface CourseRepository : JpaRepository<Course, Long> {
    fun findTop50ByIdGreaterThanOrderById(after: Long): List<Course>

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update Course c set c.seats = c.seats - 1 where c.id = :id and c.seats > 0")
    fun takeSeat(id: Long): Int
}

interface EnrollmentRepository : JpaRepository<Enrollment, Long> {
    fun existsByCourseIdAndStudent(courseId: Long, student: String): Boolean
    fun findByStudentOrderById(student: String): List<Enrollment>
}
// src/main/kotlin/academy/CourseService.kt
package academy

import org.springframework.data.repository.findByIdOrNull
import org.springframework.security.access.prepost.PreAuthorize
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

class NotFound(message: String) : RuntimeException(message)
class Conflict(message: String) : RuntimeException(message)

@Service
class CourseService(private val courses: CourseRepository, private val enrollments: EnrollmentRepository) {
    @Transactional(readOnly = true)
    fun list(after: Long) = courses.findTop50ByIdGreaterThanOrderById(after).map { it.toResponse() }

    @PreAuthorize("hasRole('TEACHER')")
    @Transactional
    fun create(input: CreateCourse) = courses.save(Course(input.title.trim(), input.seats)).toResponse()

    @Transactional
    fun enroll(courseId: Long, student: String): CourseResponse {
        if (courses.takeSeat(courseId) == 0) {
            if (!courses.existsById(courseId)) throw NotFound("找不到課程 $courseId")
            throw Conflict("課程已額滿")
        }
        if (enrollments.existsByCourseIdAndStudent(courseId, student)) throw Conflict("已經報名")
        enrollments.save(Enrollment(courseId, student))
        return checkNotNull(courses.findByIdOrNull(courseId)).toResponse()
    }

    @Transactional(readOnly = true)
    fun enrolledCourseIds(student: String) = enrollments.findByStudentOrderById(student).map { it.courseId }
}
// src/main/kotlin/academy/Api.kt
package academy

import jakarta.validation.Valid
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Size
import java.net.URI
import java.security.Principal
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.http.HttpStatus
import org.springframework.http.ProblemDetail
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.bind.annotation.RestControllerAdvice

data class CreateCourse(
    @field:NotBlank @field:Size(max = 50) val title: String,
    @field:Min(1) @field:Max(500) val seats: Int,
)

data class CourseResponse(val id: Long, val title: String, val seats: Int)

fun Course.toResponse() = CourseResponse(id, title, seats)

@RestController
class CourseController(private val service: CourseService) {
    @GetMapping("/api/courses")
    fun list(@RequestParam(defaultValue = "0") after: Long) = service.list(after)

    @PostMapping("/api/courses")
    fun create(@Valid @RequestBody input: CreateCourse): ResponseEntity<CourseResponse> {
        val course = service.create(input)
        return ResponseEntity.created(URI("/api/courses/§{course.id}")).body(course)
    }

    @PostMapping("/api/courses/{id}/enrollments")
    fun enroll(@PathVariable id: Long, principal: Principal) = service.enroll(id, principal.name)

    @GetMapping("/api/me/courses")
    fun mine(principal: Principal) = service.enrolledCourseIds(principal.name)
}

@RestControllerAdvice
class Errors {
    @ExceptionHandler
    fun notFound(error: NotFound) = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, error.message)

    @ExceptionHandler
    fun conflict(error: Conflict) = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, error.message)

    /** 兩個請求同時通過檢查時，由唯一鍵擋下其中一個。 */
    @ExceptionHandler
    fun duplicate(error: DataIntegrityViolationException) = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "資料與現有內容衝突")
}
// src/main/kotlin/academy/Security.kt
package academy

import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.http.HttpMethod
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity
import org.springframework.security.config.annotation.web.builders.HttpSecurity
import org.springframework.security.config.annotation.web.invoke
import org.springframework.security.config.http.SessionCreationPolicy
import org.springframework.security.core.userdetails.User
import org.springframework.security.crypto.factory.PasswordEncoderFactories
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.security.provisioning.InMemoryUserDetailsManager
import org.springframework.security.web.SecurityFilterChain

@Configuration
@EnableMethodSecurity
class Security {
    @Bean
    fun apiSecurity(http: HttpSecurity): SecurityFilterChain {
        http {
            authorizeHttpRequests {
                authorize(HttpMethod.GET, "/api/courses", permitAll)
                authorize(anyRequest, authenticated)
            }
            csrf { disable() } // 只供命令列與伺服器呼叫；瀏覽器使用時必須保留
            sessionManagement { sessionCreationPolicy = SessionCreationPolicy.STATELESS }
            httpBasic { }
        }
        return http.build()
    }

    @Bean
    fun encoder(): PasswordEncoder = PasswordEncoderFactories.createDelegatingPasswordEncoder()

    /** 示範帳號；正式環境改由身分服務提供。 */
    @Bean
    fun users(encoder: PasswordEncoder) = InMemoryUserDetailsManager(
        listOf("ada" to "STUDENT", "bo" to "STUDENT", "tina" to "TEACHER").map { (name, role) ->
            User.withUsername(name).password(encoder.encode("demo-$name")).roles(role).build()
        },
    )
}
# src/main/resources/application.properties
spring.datasource.url=jdbc:h2:mem:academy
# 示範用；正式環境以 Flyway 建立資料表，並改為 validate
spring.jpa.hibernate.ddl-auto=create
spring.jpa.open-in-view=false
spring.mvc.problemdetails.enabled=true`,
    out: 'POST /api/courses [Basic tina:demo-tina] {"title":" Kotlin ","seats":1} → 201 Location: /api/courses/1 {"id":1,"title":"Kotlin","seats":1}\nPOST /api/courses [Basic ada:demo-ada] {"title":"Go","seats":1} → 403 {"timestamp":"…","status":403,"error":"Forbidden","path":"/api/courses"}\nPOST /api/courses [Basic tina:demo-tina] {"title":"","seats":0} → 400 {"detail":"Invalid request content.","status":400,"title":"Bad Request"}\nPOST /api/courses/1/enrollments → 401\nPOST /api/courses/1/enrollments [Basic ada:demo-ada] → 200 {"id":1,"title":"Kotlin","seats":0}\nPOST /api/courses/1/enrollments [Basic bo:demo-bo] → 409 {"detail":"課程已額滿","status":409,"title":"Conflict"}\nPOST /api/courses/9/enrollments [Basic bo:demo-bo] → 404 {"detail":"找不到課程 9","status":404,"title":"Not Found"}\nGET /api/me/courses [Basic ada:demo-ada] → 200 [1]\nGET /api/courses → 200 [{"id":1,"title":"Kotlin","seats":0}]',
    walk: ['中括號內是以 HTTP Basic 登入的示範帳號。', '學生身分來自登入資訊，而不是請求內容，因此不能替別人報名。', '扣除名額後若發現重複報名，交易還原，名額自動恢復。', '角色檢查放在 Service，日後從其他入口呼叫也有效。', '回應使用 CourseResponse，Entity 不會直接輸出。', '測試可用 @SpringBootTest 搭配 Testcontainers 啟動 PostgreSQL，確認真正的鎖定行為。'],
    traps: [['沒有加入 plugin.spring', 'Kotlin 類別預設為 final，@Transactional 無法建立代理而啟動失敗。加入外掛。'], ['Entity 使用 data class', 'equals 會比較所有欄位，並可能觸發關聯查詢。使用一般類別。']],
    task: ['寫 @GetMapping("/api/courses/{id}") 函式 show(@PathVariable id: Long)：以 repository.findByIdOrNull(id)?.toResponse()，找不到則拋出 NotFound("找不到課程 $id")。', c`@GetMapping("/api/courses/{id}")
fun show(@PathVariable id: Long): CourseResponse =
    repository.findByIdOrNull(id)?.toResponse() ?: throw NotFound("找不到課程 $id")`, ['@GetMapping("/api/courses/{id}")', '@PathVariable id: Long', 'repository.findByIdOrNull(id)?.toResponse()', '?: throw NotFound('], 'findByIdOrNull 是 Spring Data 為 Kotlin 提供的擴充函式。'],
    taskNoRun: true,
    quiz: ['為什麼報名時不接受請求內容中的學生名稱？', ['會增加流量', '任何人都能冒用他人身分，應使用已驗證的登入資訊', 'JSON 不支援', '名稱太長'], 1, '身分必須由伺服器確認。'],
    test: { cases: ['報名成功後名額減少，並出現在自己的清單。', '最後一個名額由多人同時搶，只能成功一次。', '重複報名回傳衝突，且名額不可減少。'], code: c`package academy

import java.util.concurrent.Callable
import java.util.concurrent.Executors
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.data.repository.findByIdOrNull
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

@SpringBootTest
@AutoConfigureMockMvc
class EnrollmentApiTest(
    @Autowired private val mvc: MockMvc, @Autowired private val service: CourseService,
    @Autowired private val courses: CourseRepository, @Autowired private val enrollments: EnrollmentRepository,
) {
    private var courseId = 0L

    @BeforeEach
    fun createCourse() {
        enrollments.deleteAll()
        courseId = courses.save(Course("Kotlin", 2)).id
    }

    private fun seats() = courses.findByIdOrNull(courseId)?.seats

    @Test
    fun studentCanEnroll() {
        mvc.post("/api/courses/$courseId/enrollments") { with(user("ada")) }.andExpect {
            status { isOk() }
            jsonPath("$.seats") { value(1) }
        }
        mvc.get("/api/me/courses") { with(user("ada")) }.andExpect { content { json("[$courseId]") } }
        mvc.get("/api/me/courses") { with(user("bo")) }.andExpect { content { json("[]") } }
    }

    @Test
    fun repeatedEnrollmentRestoresSeat() {
        service.enroll(courseId, "ada")
        assertFailsWith<Conflict> { service.enroll(courseId, "ada") }
        assertEquals(1, seats())
        assertEquals(1, enrollments.count())
    }

    @Test
    fun concurrentRequestsNeverOversell() {
        val results = Executors.newFixedThreadPool(8).use { pool ->
            pool.invokeAll(List(20) { Callable { runCatching { service.enroll(courseId, "student-$it") } } }).map { it.get() }
        }
        assertEquals(2, results.count { it.isSuccess })
        assertEquals(2, enrollments.count())
        assertEquals(0, seats())
    }

    @Test
    fun onlyTeacherCreatesCourse() {
        for ((role, expected) in listOf("STUDENT" to 403, "TEACHER" to 201)) {
            mvc.post("/api/courses") {
                with(user("someone").roles(role))
                contentType = org.springframework.http.MediaType.APPLICATION_JSON
                content = """{"title":"New","seats":5}"""
            }.andExpect { status { isEqualTo(expected) } }
        }
    }
}`, debug: '整合測試啟動失敗時，先確認應用程式能單獨執行。測試互相影響多半是資料沒有清除；並行測試不可使用 @Transactional 包住整個測試，否則其他執行緒看不到資料。', quiz: ['為什麼並行測試不能把整個測試包在 @Transactional 中？', ['會太慢', '其他執行緒使用不同交易，看不到尚未提交的課程', 'JUnit 不支援', '會自動提交'], 1, '改在每個測試前清除資料。'] }
  },
  'java-kotlin-capstone': {
    why: '總整專案示範正式平台常見的架構：核心規則以純 Java 或 Kotlin 撰寫，不依賴框架；外層以 Spring Boot 提供 API 與資料庫。兩種語言放在同一專案，核心保留現有的 Java 類別，新功能以 Kotlin 開發。\n\n它也處理單機練習看不到的問題。用戶端逾時後會重送請求，因此以 Idempotency-Key 保存第一次的結果，重送時直接回傳，不會重複報名。報名成功後要寄通知，但寄信服務可能失敗：若在交易中直接寄送，資料還原後信件卻已寄出。解法是 outbox：把待寄事件與報名資料寫入同一個交易，再由背景工作寄送，失敗時延後重試，超過次數則標示失敗供人工處理。這是至少一次的傳送，接收端也要能忽略重複。上線前還要準備監控、備份還原演練、資料遷移順序與回復步驟。',
    code: c`// src/main/java/academy/core/EnrollmentPolicy.java
package academy.core;

import java.time.Instant;

/** 純規則，不依賴 Spring 與資料庫。 */
public final class EnrollmentPolicy {
    public enum Decision { ACCEPTED, CLOSED, FULL, ALREADY_ENROLLED }

    public record Course(int capacity, int enrolled, Instant closesAt) {
    }

    private EnrollmentPolicy() {
    }

    public static Decision decide(Course course, boolean alreadyEnrolled, Instant now) {
        if (alreadyEnrolled) {
            return Decision.ALREADY_ENROLLED;
        }
        if (!now.isBefore(course.closesAt())) {
            return Decision.CLOSED;
        }
        return course.enrolled() < course.capacity() ? Decision.ACCEPTED : Decision.FULL;
    }
}
// src/main/kotlin/academy/Application.kt
package academy

import java.time.Clock
import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.runApplication
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Profile
import org.springframework.scheduling.annotation.EnableScheduling
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

@SpringBootApplication
class Application {
    @Bean
    fun clock(): Clock = Clock.systemUTC()
}

fun main(args: Array<String>) {
    runApplication<Application>(*args)
}

/** 正式環境以 worker 設定檔另外啟動，與網站分開擴充。 */
@Component
@Profile("worker")
@EnableScheduling
class OutboxSchedule(private val outbox: Outbox) {
    @Scheduled(fixedDelay = 1_000)
    fun run() {
        outbox.deliverDue()
    }
}
// src/main/kotlin/academy/Enrollments.kt
package academy

import academy.core.EnrollmentPolicy
import academy.core.EnrollmentPolicy.Decision
import java.time.Clock
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset
import org.springframework.dao.DuplicateKeyException
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Service
import org.springframework.transaction.support.TransactionTemplate

class CourseMissing : RuntimeException("找不到課程")
class KeyReused : RuntimeException("Idempotency-Key 已用於不同的請求")

fun Instant.utc(): OffsetDateTime = atOffset(ZoneOffset.UTC)

@Service
class Enrollments(private val db: JdbcClient, private val transaction: TransactionTemplate, private val clock: Clock) {
    private data class Saved(val request: String, val decision: String)

    fun enroll(student: String, courseId: Long, key: String): Decision {
        val request = "enroll:$courseId"
        return replay(student, key, request) ?: try {
            checkNotNull(transaction.execute { enrollOnce(student, courseId, key, request) })
        } catch (error: DuplicateKeyException) {
            // 相同的請求同時抵達，另一個已先完成
            replay(student, key, request) ?: throw error
        }
    }

    private fun replay(student: String, key: String, request: String): Decision? {
        val saved = db.sql("SELECT request, decision FROM idempotency_keys WHERE student = ? AND request_key = ?")
            .params(student, key).query(Saved::class.java).optional().orElse(null) ?: return null
        if (saved.request != request) throw KeyReused()
        return Decision.valueOf(saved.decision)
    }

    private fun enrollOnce(student: String, courseId: Long, key: String, request: String): Decision {
        val course = db.sql(
            """
            SELECT capacity, closes_at, (SELECT COUNT(*) FROM enrollments WHERE course_id = courses.id) AS enrolled
            FROM courses WHERE id = ? FOR UPDATE
            """,
        ).param(courseId).query { row, _ ->
            EnrollmentPolicy.Course(row.getInt("capacity"), row.getInt("enrolled"), row.getObject("closes_at", OffsetDateTime::class.java).toInstant())
        }.optional().orElseThrow { CourseMissing() }
        val exists = db.sql("SELECT COUNT(*) FROM enrollments WHERE course_id = ? AND student = ?")
            .params(courseId, student).query(Int::class.javaObjectType).single() > 0
        val decision = EnrollmentPolicy.decide(course, exists, clock.instant())

        db.sql("INSERT INTO idempotency_keys (student, request_key, request, decision) VALUES (?, ?, ?, ?)")
            .params(student, key, request, decision.name).update()
        if (decision == Decision.ACCEPTED) {
            db.sql("INSERT INTO enrollments (course_id, student) VALUES (?, ?)").params(courseId, student).update()
            db.sql("INSERT INTO outbox (recipient, message, next_attempt_at) VALUES (?, ?, ?)")
                .params(student, "課程 $courseId 報名成功", clock.instant().utc()).update()
        }
        return decision
    }
}
// src/main/kotlin/academy/Outbox.kt
package academy

import java.time.Clock
import org.slf4j.LoggerFactory
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Component
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

fun interface Notifier {
    /** eventId 讓接收端能忽略重複的通知。 */
    fun send(eventId: Long, recipient: String, message: String)
}

/** 示範用：每則通知第一次寄送失敗。 */
@Component
class FlakyNotifier : Notifier {
    private val seen = java.util.concurrent.ConcurrentHashMap.newKeySet<Long>()

    override fun send(eventId: Long, recipient: String, message: String) =
        check(!seen.add(eventId)) { "寄信服務忙碌" }
}

@Service
class Outbox(private val db: JdbcClient, private val notifier: Notifier, private val clock: Clock) {
    private data class Event(val id: Long, val recipient: String, val message: String, val attempts: Int)

    private val log = LoggerFactory.getLogger(javaClass)

    /** 以 SKIP LOCKED 取得事件，可同時執行多個 worker。 */
    @Transactional
    fun deliverDue(): Int {
        val now = clock.instant()
        val events = db.sql(
            """
            SELECT id, recipient, message, attempts FROM outbox
            WHERE status = 'pending' AND next_attempt_at <= ? ORDER BY id LIMIT 20 FOR UPDATE SKIP LOCKED
            """,
        ).param(now.utc()).query(Event::class.java).list().filterNotNull()
        return events.count { event ->
            val sent = try {
                notifier.send(event.id, event.recipient, event.message)
                true
            } catch (error: RuntimeException) {
                log.warn("outbox event={} attempt={} failed", event.id, event.attempts + 1, error)
                false
            }
            val attempts = event.attempts + 1
            val status = if (sent) "sent" else if (attempts >= MAX_ATTEMPTS) "failed" else "pending"
            db.sql("UPDATE outbox SET status = ?, attempts = ?, next_attempt_at = ? WHERE id = ?")
                .params(status, attempts, now.plusSeconds(1L shl attempts).utc(), event.id).update()
            sent
        }
    }

    fun counts(): Map<String, Long> = db.sql("SELECT status, COUNT(*) AS total FROM outbox GROUP BY status ORDER BY status")
        .query { row, _ -> row.getString("status") to row.getLong("total") }.list().toMap()

    companion object {
        const val MAX_ATTEMPTS = 5
    }
}
// src/main/kotlin/academy/Api.kt
package academy

import academy.core.EnrollmentPolicy.Decision
import java.security.Principal
import org.springframework.http.HttpStatus
import org.springframework.http.ProblemDetail
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RestController

@RestController
class Api(private val enrollments: Enrollments, private val outbox: Outbox) {
    @PostMapping("/api/courses/{id}/enrollments")
    fun enroll(@PathVariable id: Long, @RequestHeader("Idempotency-Key") key: String, principal: Principal): ResponseEntity<Map<String, String>> {
        if (key.length !in 8..64) return ResponseEntity.badRequest().body(mapOf("error" to "Idempotency-Key 須為 8 到 64 字"))
        val decision = enrollments.enroll(principal.name, id, key)
        val status = when (decision) {
            Decision.ACCEPTED -> HttpStatus.CREATED
            Decision.CLOSED, Decision.FULL, Decision.ALREADY_ENROLLED -> HttpStatus.CONFLICT
        }
        return ResponseEntity.status(status).body(mapOf("result" to decision.name.lowercase()))
    }

    @GetMapping("/api/admin/outbox")
    fun outbox() = outbox.counts()

    @PostMapping("/api/admin/outbox/deliver")
    fun deliver() = mapOf("sent" to outbox.deliverDue())

    @ExceptionHandler
    fun missing(error: CourseMissing) = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, error.message)

    @ExceptionHandler
    fun reused(error: KeyReused) = ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_CONTENT, error.message)
}
// src/main/kotlin/academy/Security.kt
package academy

import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.security.config.annotation.web.builders.HttpSecurity
import org.springframework.security.config.annotation.web.invoke
import org.springframework.security.config.http.SessionCreationPolicy
import org.springframework.security.core.userdetails.User
import org.springframework.security.crypto.factory.PasswordEncoderFactories
import org.springframework.security.provisioning.InMemoryUserDetailsManager
import org.springframework.security.web.SecurityFilterChain

@Configuration
class Security {
    @Bean
    fun apiSecurity(http: HttpSecurity): SecurityFilterChain {
        http {
            authorizeHttpRequests {
                authorize("/actuator/health/**", permitAll)
                authorize("/api/admin/**", hasRole("ADMIN"))
                authorize(anyRequest, authenticated)
            }
            csrf { disable() } // 只供命令列與伺服器呼叫；瀏覽器使用時必須保留
            sessionManagement { sessionCreationPolicy = SessionCreationPolicy.STATELESS }
            httpBasic { }
        }
        return http.build()
    }

    /** 示範帳號；正式環境改由身分服務提供。 */
    @Bean
    fun users(): InMemoryUserDetailsManager {
        val encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder()
        return InMemoryUserDetailsManager(listOf("ada" to "STUDENT", "bo" to "STUDENT", "root" to "ADMIN").map { (name, role) ->
            User.withUsername(name).password(encoder.encode("demo-$name")).roles(role).build()
        })
    }
}
-- src/main/resources/schema.sql
CREATE TABLE courses (id BIGINT PRIMARY KEY, title VARCHAR(50) NOT NULL, capacity INT NOT NULL, closes_at TIMESTAMP WITH TIME ZONE NOT NULL);
CREATE TABLE enrollments (course_id BIGINT NOT NULL REFERENCES courses (id), student VARCHAR(50) NOT NULL, PRIMARY KEY (course_id, student));
CREATE TABLE idempotency_keys (
  student VARCHAR(50) NOT NULL, request_key VARCHAR(64) NOT NULL, request VARCHAR(100) NOT NULL, decision VARCHAR(20) NOT NULL,
  PRIMARY KEY (student, request_key)
);
CREATE TABLE outbox (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, recipient VARCHAR(50) NOT NULL, message VARCHAR(200) NOT NULL,
  status VARCHAR(10) DEFAULT 'pending' NOT NULL, attempts INT DEFAULT 0 NOT NULL, next_attempt_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX outbox_due ON outbox (status, next_attempt_at);
-- src/main/resources/data.sql
INSERT INTO courses VALUES (1, 'Kotlin', 1, TIMESTAMP WITH TIME ZONE '2099-01-01 00:00:00+00:00');
INSERT INTO courses VALUES (2, 'Java', 9, TIMESTAMP WITH TIME ZONE '2020-01-01 00:00:00+00:00');
# src/main/resources/application.properties
spring.datasource.url=jdbc:h2:mem:platform
spring.sql.init.mode=always
spring.mvc.problemdetails.enabled=true
spring.threads.virtual.enabled=true
server.shutdown=graceful
management.endpoint.health.probes.enabled=true
management.endpoints.web.exposure.include=health`,
    out: 'POST /api/courses/1/enrollments [Basic ada:demo-ada; Idempotency-Key: request-1] → 201 {"result":"accepted"}\nPOST /api/courses/1/enrollments [Basic ada:demo-ada; Idempotency-Key: request-1] → 201 {"result":"accepted"}\nPOST /api/courses/2/enrollments [Basic ada:demo-ada; Idempotency-Key: request-1] → 422 {"detail":"Idempotency-Key 已用於不同的請求","status":422,"title":"Unprocessable Content"}\nPOST /api/courses/1/enrollments [Basic ada:demo-ada; Idempotency-Key: request-2] → 409 {"result":"already_enrolled"}\nPOST /api/courses/1/enrollments [Basic bo:demo-bo; Idempotency-Key: request-1] → 409 {"result":"full"}\nPOST /api/courses/2/enrollments [Basic bo:demo-bo; Idempotency-Key: request-2] → 409 {"result":"closed"}\nPOST /api/courses/1/enrollments [Basic bo:demo-bo] → 400 {"detail":"Required header \'Idempotency-Key\' is not present.","status":400,"title":"Bad Request"}\nGET /api/admin/outbox [Basic bo:demo-bo] → 403 {"timestamp":"…","status":403,"error":"Forbidden","path":"/api/admin/outbox"}\nPOST /api/admin/outbox/deliver [Basic root:demo-root] → 200 {"sent":0}\nGET /api/admin/outbox [Basic root:demo-root] → 200 {"pending":1}\nGET /actuator/health/readiness → 200 {"status":"UP"}',
    walk: ['中括號內是登入帳號與請求標頭。', 'EnrollmentPolicy 不使用 Spring，可直接以單元測試涵蓋所有規則。', '相同的 key 重送時得到第一次的結果；用於不同課程則拒絕。', 'FOR UPDATE 鎖定課程，同一門課的報名會依序處理，因此不會超收。', '報名、key 與待寄事件在同一個交易，不會只完成一部分。', '第一次寄送失敗後，事件仍是 pending，等待時間逐次加倍。', '本機以記憶體資料庫示範；正式環境使用 PostgreSQL，並以 --spring.profiles.active=worker 啟動背景工作。'],
    traps: [['在交易中直接寄信', '交易還原後信件已送出，也會長時間鎖住資料。改用 outbox。'], ['一開始就拆成多個微服務', '要處理網路失敗與資料一致，難度大增。先以模組分界，真正需要時再拆分。']],
    task: ['寫 Kotlin 函式 fun nextDelaySeconds(attempts: Int, max: Long = 3600): Long：attempts 小於 1 以 require 拒絕；回傳 2 的 attempts 次方，次方最多取 20，且結果不超過 max。', c`fun nextDelaySeconds(attempts: Int, max: Long = 3600): Long {
    require(attempts >= 1) { "attempts must be positive" }
    return (1L shl attempts.coerceAtMost(20)).coerceAtMost(max)
}`, ['max: Long = 3600', 'require(attempts >= 1)', '1L shl attempts.coerceAtMost(20)', '.coerceAtMost(max)'], '限制次方可避免位移過大而得到錯誤數字。'],
    quiz: ['outbox 保證通知至少傳送一次，因此接收端必須做什麼？', ['回傳 500', '依事件編號忽略重複的通知', '刪除資料', '關閉重試'], 1, '寄送成功但更新狀態前中斷時，就會再寄一次。'],
    test: { cases: ['報名成功應同時產生一筆待寄事件。', '相同 key 同時送出多次，只能報名一次。', '寄送持續失敗時應延後重試，達上限後停止。'], code: c`package academy

import academy.core.EnrollmentPolicy.Decision
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.jdbc.datasource.DataSourceTransactionManager
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder
import org.springframework.transaction.support.TransactionTemplate
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class PlatformTest {
    private class ManualClock(var now: Instant) : Clock() {
        override fun instant() = now
        override fun getZone(): ZoneOffset = ZoneOffset.UTC
        override fun withZone(zone: java.time.ZoneId) = this
    }

    private val clock = ManualClock(Instant.parse("2026-09-01T00:00:00Z"))
    private val database = EmbeddedDatabaseBuilder().generateUniqueName(true)
        .setType(org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType.H2).build()
    private val db = JdbcClient.create(database)
    private val enrollments = Enrollments(db, TransactionTemplate(DataSourceTransactionManager(database)), clock)

    @BeforeEach
    fun createTables() {
        for (file in listOf("schema.sql", "data.sql")) {
            org.springframework.jdbc.datasource.init.ScriptUtils.executeSqlScript(
                database.connection, org.springframework.core.io.ClassPathResource(file),
            )
        }
    }

    private fun count(table: String) = db.sql("SELECT COUNT(*) FROM $table").query(Int::class.javaObjectType).single()

    @Test
    fun acceptedEnrollmentCreatesEvent() {
        assertEquals(Decision.ACCEPTED, enrollments.enroll("ada", 1, "request-1"))
        assertEquals(Decision.FULL, enrollments.enroll("bo", 1, "request-1"))
        assertEquals(1, count("enrollments"))
        assertEquals(1, count("outbox"))
        assertFailsWith<KeyReused> { enrollments.enroll("ada", 2, "request-1") }
    }

    @Test
    fun concurrentRetriesReturnSameResult() {
        val results = Executors.newFixedThreadPool(8).use { pool ->
            pool.invokeAll(List(16) { Callable { enrollments.enroll("ada", 1, "same-key") } }).map { it.get() }
        }
        assertEquals(setOf(Decision.ACCEPTED), results.toSet())
        assertEquals(1, count("outbox"))
    }

    @Test
    fun missingCourseSavesNothing() {
        assertFailsWith<CourseMissing> { enrollments.enroll("ada", 9, "request-9") }
        assertEquals(0, count("idempotency_keys"))
    }

    @Test
    fun failedDeliveryWaitsAndStops() {
        var calls = 0
        val outbox = Outbox(db, { _, _, _ -> calls++; error("down") }, clock)
        enrollments.enroll("ada", 1, "request-1")
        assertEquals(0, outbox.deliverDue())
        assertEquals(0, outbox.deliverDue())
        assertEquals(1, calls)
        repeat(10) {
            clock.now = clock.now.plusSeconds(60)
            outbox.deliverDue()
        }
        assertEquals(Outbox.MAX_ATTEMPTS, calls)
        assertEquals(mapOf("failed" to 1L), outbox.counts())
    }

    @Test
    fun recoveredServiceReceivesEventOnce() {
        val sent = mutableListOf<String>()
        enrollments.enroll("ada", 1, "request-1")
        val outbox = Outbox(db, { id, to, _ -> sent += "$id:$to" }, clock)
        assertEquals(1, outbox.deliverDue())
        clock.now = clock.now.plusSeconds(3600)
        assertEquals(0, outbox.deliverDue())
        assertEquals(listOf("1:ada"), sent)
    }
}`, debug: '通知沒有寄出時，依序查詢 outbox 的 status、attempts 與 next_attempt_at，再以 event 編號搜尋紀錄。大量 pending 代表 worker 沒有執行或外部服務中斷，應設定警示。', quiz: ['為什麼要讓相同 key 的請求同時執行，而不只依序執行？', ['比較快', '同時抵達時都查不到舊結果，才能驗證唯一鍵的保護', '測試排程', '避免建立資料'], 1, '真實的重送常發生在第一次尚未完成時。'] }
  }
};
