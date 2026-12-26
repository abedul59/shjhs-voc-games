import { code as c } from '../code.js';

export default {
  'jvm-memory-gc': {
    why: 'JVM 的記憶體主要分為：heap 存放物件，由垃圾回收（GC）管理；每個執行緒各有 stack，存放方法呼叫與區域變數；metaspace 存放類別資訊。只要從 GC root（執行中的區域變數、static 欄位等）還能到達，物件就不會被回收，因此 Java 仍會有記憶體洩漏：不再需要的物件被 static 集合、快取或未移除的監聽器持續引用。\n\n多數物件很快就不再使用，GC 因此頻繁清理年輕區，成本很低。G1 是伺服器環境預設的收集器；需要極短停頓可考慮 ZGC。調整前先量測：以 -Xlog:gc 觀察停頓，以 heap dump 找出占用者。在容器中以 -XX:MaxRAMPercentage 設定上限，並保留空間給 stack 與 metaspace。不要呼叫 System.gc()，也不要依賴 finalize。',
    code: c`import java.lang.management.ManagementFactory;
import java.lang.ref.Reference;
import java.lang.ref.WeakReference;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.WeakHashMap;

public class MemoryDemo {
    static final class BoundedCache<K, V> extends LinkedHashMap<K, V> {
        private static final long serialVersionUID = 1L;
        private final int limit;

        BoundedCache(int limit) {
            super(16, 0.75f, true);
            this.limit = limit;
        }

        @Override
        protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
            return size() > limit;
        }
    }

    private static int depth;

    static void recurse() {
        depth++;
        recurse();
    }

    static boolean collected(WeakReference<?> reference) throws InterruptedException {
        for (int attempt = 0; attempt < 50 && reference.get() != null; attempt++) {
            System.gc(); // 只為了示範，正式程式不應呼叫
            Thread.sleep(10);
        }
        return reference.get() == null;
    }

    public static void main(String[] args) throws InterruptedException {
        byte[] data = new byte[1_000_000];
        var reference = new WeakReference<>(data);
        System.out.println("仍有引用，被回收：" + (reference.get() == null));
        Reference.reachabilityFence(data);
        data = null;
        System.out.println("沒有引用後，被回收：" + collected(reference));

        Map<Object, String> names = new WeakHashMap<>();
        Object key = new Object();
        names.put(key, "暫存");
        var keyReference = new WeakReference<>(key);
        key = null;
        System.out.println("WeakHashMap 的鍵被回收：" + collected(keyReference) + "，剩餘 " + names.size());

        var cache = new BoundedCache<Integer, byte[]>(100);
        for (int id = 0; id < 10_000; id++) {
            cache.put(id, new byte[1024]);
        }
        System.out.println("有上限的快取保留 " + cache.size() + " 筆");

        try {
            recurse();
        } catch (StackOverflowError error) {
            System.out.println("stack 用盡，深度超過 1000：" + (depth > 1000));
        }
        try {
            long[] huge = new long[Integer.MAX_VALUE];
            System.out.println(huge.length);
        } catch (OutOfMemoryError error) {
            System.out.println("無法配置過大的陣列");
        }
        long used = ManagementFactory.getMemoryMXBean().getHeapMemoryUsage().getUsed();
        System.out.println("可取得 heap 用量：" + (used > 0));
    }
}`,
    out: '仍有引用，被回收：false\n沒有引用後，被回收：true\nWeakHashMap 的鍵被回收：true，剩餘 0\n有上限的快取保留 100 筆\nstack 用盡，深度超過 1000：true\n無法配置過大的陣列\n可取得 heap 用量：true',
    walk: ['WeakReference 不會阻止回收，適合用來觀察物件是否仍存在。', '把 data 設為 null 後，沒有任何強引用，才可能被回收。', '一般 HashMap 會一直保留鍵與值；快取必須有數量或時間上限。', '無限遞迴耗盡的是 stack，而不是 heap。', '診斷指令：jcmd <pid> GC.heap_info 查看用量，jcmd <pid> GC.heap_dump 檔名 匯出後以 Eclipse MAT 分析。'],
    traps: [['static Map 當成快取，只加入不移除', '記憶體持續成長直到 OutOfMemoryError。使用有上限與期限的快取，例如 Caffeine。'], ['容器限制 512 MB，卻設定 -Xmx512m', 'heap 以外的記憶體會讓容器被強制終止。保留約四分之一的空間。']],
    task: ['寫方法 static int maxHeapMegabytes(int containerMegabytes, int percent)：percent 須為 1 到 90，否則拋出 IllegalArgumentException；回傳容器記憶體乘以百分比的整數。', c`static int maxHeapMegabytes(int containerMegabytes, int percent) {
    if (percent < 1 || percent > 90) {
        throw new IllegalArgumentException("percent must be 1 to 90");
    }
    return Math.toIntExact((long) containerMegabytes * percent / 100);
}`, ['percent < 1 || percent > 90', 'throw new IllegalArgumentException(', '(long) containerMegabytes * percent / 100'], '先轉成 long 再相乘，避免溢位。'],
    quiz: ['Java 有垃圾回收，為什麼仍會發生記憶體洩漏？', ['GC 會隨機失敗', '不需要的物件仍被其他物件引用，GC 不能回收', 'heap 太大', '類別太多'], 1, '常見來源是沒有上限的 static 集合。'],
    test: { cases: ['取消註冊後，發送事件不應再通知。', '重複取消不可出錯；多個監聽器各自獨立。', '監聽器關閉後，發布者不可再持有引用，避免洩漏。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;

class EventBusTest {
    interface Subscription extends AutoCloseable {
        @Override
        void close();
    }

    static final class EventBus {
        private final List<Consumer<String>> listeners = new CopyOnWriteArrayList<>();

        Subscription subscribe(Consumer<String> listener) {
            listeners.add(listener);
            return () -> listeners.remove(listener);
        }

        void publish(String event) {
            listeners.forEach(listener -> listener.accept(event));
        }

        int size() {
            return listeners.size();
        }
    }

    private final EventBus bus = new EventBus();

    @Test
    void closedSubscriptionReceivesNothing() {
        List<String> first = new ArrayList<>();
        List<String> second = new ArrayList<>();
        try (var subscription = bus.subscribe(first::add)) {
            bus.subscribe(second::add);
            bus.publish("a");
            subscription.close();
        }
        bus.publish("b");
        assertEquals(List.of("a"), first);
        assertEquals(List.of("a", "b"), second);
        assertEquals(1, bus.size());
    }

    @Test
    void busDoesNotKeepClosedListener() throws InterruptedException {
        List<String> events = new ArrayList<>();
        var reference = new WeakReference<>(events);
        bus.subscribe(events::add).close();
        events = null;
        for (int attempt = 0; attempt < 50 && reference.get() != null; attempt++) {
            System.gc();
            Thread.sleep(10);
        }
        assertNull(reference.get());
    }
}`, debug: '懷疑洩漏時，間隔一段時間各取一份 heap dump，比較哪種物件持續增加，再查看它到 GC root 的引用路徑。啟動參數加上 -XX:+HeapDumpOnOutOfMemoryError，可保留發生當下的狀態。', quiz: ['為什麼 subscribe 要回傳可關閉的 Subscription？', ['增加速度', '讓使用者能取消註冊，避免監聽器一直被引用', '產生紀錄', '支援 null'], 1, '忘記移除監聽器是常見的洩漏來源。'] }
  },
  'executors-locks': {
    why: '多個執行緒同時讀寫共用資料時會產生競爭：count++ 實際上是讀取、加一、寫回三步，兩個執行緒交錯就會少算。此外，一個執行緒的寫入，其他執行緒不一定立即看得到，需要同步機制建立可見性。\n\n首選是避免共用可變狀態，改用不可變物件與訊息傳遞。必須共用時，單一數值用 AtomicInteger 或 LongAdder，集合用 ConcurrentHashMap，多個欄位要一起維持一致則用 synchronized 或 ReentrantLock。鎖的範圍要小，不可在持有鎖時呼叫外部服務；需要多把鎖時固定取得順序，避免死結。volatile 只保證可見性，不保證複合操作。不要自行 new Thread，使用 ExecutorService 管理數量與關閉；佇列要有上限，否則負載過高時會耗盡記憶體。',
    code: c`import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

public class ConcurrencyDemo {
    static final class SeatCounter {
        private int seats;

        SeatCounter(int seats) {
            this.seats = seats;
        }

        synchronized boolean reserve() {
            if (seats == 0) {
                return false;
            }
            seats--;
            return true;
        }
    }

    static final class Account {
        final int id;
        long balance;

        Account(int id, long balance) {
            this.id = id;
            this.balance = balance;
        }

        static void transfer(Account from, Account to, long cents) {
            Account first = from.id < to.id ? from : to;
            Account second = first == from ? to : from;
            synchronized (first) {
                synchronized (second) {
                    from.balance -= cents;
                    to.balance += cents;
                }
            }
        }
    }

    public static void main(String[] args) throws InterruptedException, ExecutionException {
        var seats = new SeatCounter(100);
        var successes = new AtomicInteger();
        var words = new ConcurrentHashMap<String, Integer>();
        var a = new Account(1, 1000);
        var b = new Account(2, 1000);
        try (var pool = Executors.newFixedThreadPool(8)) {
            for (int task = 0; task < 1000; task++) {
                boolean forward = task % 2 == 0;
                pool.submit(() -> {
                    if (seats.reserve()) {
                        successes.incrementAndGet();
                    }
                    words.merge("java", 1, Integer::sum);
                    Account.transfer(forward ? a : b, forward ? b : a, 1);
                });
            }
        }
        System.out.println("成功 " + successes + "，次數 " + words + "，總額 " + (a.balance + b.balance));

        try (var pool = Executors.newFixedThreadPool(4)) {
            List<Callable<Integer>> tasks = new ArrayList<>();
            for (int number = 1; number <= 5; number++) {
                int value = number;
                tasks.add(() -> value * value);
            }
            int sum = 0;
            for (Future<Integer> future : pool.invokeAll(tasks)) {
                sum += future.get();
            }
            System.out.println("平方和 " + sum);

            Future<Integer> failed = pool.submit(() -> Integer.parseInt("x"));
            try {
                failed.get();
            } catch (ExecutionException error) {
                System.out.println("工作失敗：" + error.getCause().getClass().getSimpleName());
            }
        }

        var release = new CountDownLatch(1);
        int rejected = 0;
        try (var pool = new ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS, new ArrayBlockingQueue<>(2))) {
            for (int task = 0; task < 5; task++) {
                try {
                    pool.submit(() -> release.await(5, TimeUnit.SECONDS));
                } catch (RejectedExecutionException error) {
                    rejected++;
                }
            }
            release.countDown();
        }
        System.out.println("執行 1 個、排隊 2 個、拒絕 " + rejected + " 個");
    }
}`,
    out: '成功 100，次數 {java=1000}，總額 2000\n平方和 55\n工作失敗：NumberFormatException\n執行 1 個、排隊 2 個、拒絕 2 個',
    walk: ['1000 個請求只有 100 個成功，檢查與扣除在同一把鎖內完成。', 'merge 在 ConcurrentHashMap 中是單一不可分割的操作。', '兩個方向的轉帳都先鎖定編號較小的帳戶，因此不會死結。', '工作中的例外存放在 Future，沒有呼叫 get 就不會發現。', 'Java 19 起 ExecutorService 可放進 try，離開時會等待工作完成。', '有上限的佇列在滿載時拒絕新工作，讓系統能明確回應忙碌。'],
    traps: [['if (map.containsKey(k)) map.put(...)', '兩步之間可能被其他執行緒插入。使用 putIfAbsent、merge 或 computeIfAbsent。'], ['submit 後不處理 Future', '例外完全消失。呼叫 get，或在工作內記錄錯誤。']],
    task: ['寫 final class Counter：以 synchronized 方法 increment() 將 long value 加 1，synchronized 方法 value() 回傳目前值。', c`final class Counter {
    private long value;

    synchronized void increment() {
        value++;
    }

    synchronized long value() {
        return value;
    }
}`, ['private long value;', 'synchronized void increment()', 'value++;', 'synchronized long value()', 'return value;'], '讀取也需要同步，才能保證看到最新的值。'],
    quiz: ['欄位宣告為 volatile 後，count++ 就執行緒安全嗎？', ['是', '不是，它只保證可見性，讀取與寫回之間仍可能交錯', '只有 int 可以', '只有單核心可以'], 1, '使用 AtomicInteger 或鎖。'],
    test: { cases: ['大量執行緒同時累加，結果應完全正確。', '同一個鍵同時載入時，只能執行一次。', '載入失敗後應可重試，不可留下錯誤的結果。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.ArrayList;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Function;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

@Timeout(value = 10, unit = TimeUnit.SECONDS)
class OnceCacheTest {
    static final class OnceCache<K, V> {
        private final Map<K, V> values = new ConcurrentHashMap<>();
        private final Function<K, V> loader;

        OnceCache(Function<K, V> loader) {
            this.loader = loader;
        }

        V get(K key) {
            return values.computeIfAbsent(key, loader);
        }
    }

    @Test
    void loadsOnceUnderContention() throws Exception {
        var loads = new AtomicInteger();
        var cache = new OnceCache<String, Integer>(key -> {
            loads.incrementAndGet();
            return key.length();
        });
        var start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(16)) {
            var futures = new ArrayList<Future<Integer>>();
            for (int task = 0; task < 200; task++) {
                futures.add(pool.submit(() -> {
                    start.await();
                    return cache.get("java");
                }));
            }
            start.countDown();
            for (var future : futures) {
                assertEquals(4, future.get());
            }
        }
        assertEquals(1, loads.get());
    }

    @Test
    void failedLoadCanBeRetried() {
        var attempts = new AtomicInteger();
        var cache = new OnceCache<String, String>(key -> {
            if (attempts.incrementAndGet() == 1) {
                throw new IllegalStateException("temporary");
            }
            return "ok";
        });
        assertThrows(IllegalStateException.class, () -> cache.get("a"));
        assertEquals("ok", cache.get("a"));
        assertEquals("ok", cache.get("a"));
        assertEquals(2, attempts.get());
    }
}`, debug: '程式停住時執行 jstack <pid>，查看 BLOCKED 的執行緒在等哪把鎖；發現死結時會直接列出。競爭問題不易重現，可用 CountDownLatch 讓所有執行緒同時開始，並重複執行多次。', quiz: ['CountDownLatch 在這個測試中有什麼作用？', ['計算執行時間', '讓所有工作同時開始，提高競爭發生的機會', '限制執行緒數', '處理例外'], 1, '若工作依序開始，錯誤的實作也可能通過。'] }
  },
  'completable-future': {
    why: 'CompletableFuture 表示未來才會得到的結果，並可描述後續步驟：thenApply 轉換結果、thenCompose 接續另一個非同步工作、thenCombine 合併兩個獨立結果、allOf 等待全部完成。與 Future.get() 不同，它不需要占住一個執行緒等待。\n\n錯誤會沿著鏈往下傳遞，以 exceptionally 提供替代值，或以 handle 同時處理成功與失敗；原始例外通常包在 CompletionException 中。每個外部呼叫都要設定 orTimeout。沒有指定執行緒池時會使用共用的 ForkJoinPool，執行會阻塞的工作要傳入自己的 Executor，避免影響其他功能。取消只會讓結果標示為已取消，不會中斷已在執行的工作。Java 21 起，若流程以阻塞呼叫為主，改用虛擬執行緒寫成一般同步程式通常更容易閱讀。',
    code: c`import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

public class FuturesDemo {
    record Dashboard(String user, List<String> courses, int unread) {}

    private static final ExecutorService POOL = Executors.newFixedThreadPool(4);

    static CompletableFuture<String> user(int id) {
        return CompletableFuture.supplyAsync(() -> {
            if (id <= 0) {
                throw new IllegalArgumentException("找不到使用者 " + id);
            }
            return "Ada";
        }, POOL);
    }

    static CompletableFuture<List<String>> courses(String user) {
        return CompletableFuture.supplyAsync(() -> List.of(user + " 的 Java", user + " 的 Kotlin"), POOL);
    }

    static CompletableFuture<Integer> unread(boolean available) {
        return CompletableFuture.supplyAsync(() -> {
            if (!available) {
                throw new IllegalStateException("訊息服務中斷");
            }
            return 3;
        }, POOL);
    }

    static CompletableFuture<Dashboard> dashboard(int id, boolean messagesAvailable) {
        var unread = unread(messagesAvailable).exceptionally(error -> 0);
        return user(id).thenCompose(name ->
            courses(name).thenCombine(unread, (courses, count) -> new Dashboard(name, courses, count)));
    }

    static <T> CompletableFuture<List<T>> all(List<CompletableFuture<T>> futures) {
        return CompletableFuture.allOf(futures.toArray(CompletableFuture[]::new))
            .thenApply(ignored -> futures.stream().map(CompletableFuture::join).toList());
    }

    public static void main(String[] args) throws InterruptedException {
        System.out.println(dashboard(1, true).join());
        System.out.println(dashboard(1, false).join().unread());
        System.out.println(dashboard(0, true).handle((result, error) ->
            error == null ? "成功" : error.getClass().getSimpleName() + " ← " + error.getCause().getMessage()).join());

        System.out.println(all(List.of(user(1), user(2).thenApply(String::toUpperCase))).join());

        var never = new CompletableFuture<String>().orTimeout(20, TimeUnit.MILLISECONDS);
        try {
            never.join();
        } catch (CompletionException error) {
            System.out.println("逾時：" + (error.getCause() instanceof TimeoutException));
        }

        var started = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var finished = new CountDownLatch(1);
        var running = CompletableFuture.runAsync(() -> {
            started.countDown();
            try {
                release.await();
                finished.countDown();
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
            }
        }, POOL);
        started.await();
        running.cancel(true);
        release.countDown();
        System.out.println("已取消：" + running.isCancelled() + "，工作仍執行完：" + finished.await(2, TimeUnit.SECONDS));
        POOL.shutdown();
    }
}`,
    out: 'Dashboard[user=Ada, courses=[Ada 的 Java, Ada 的 Kotlin], unread=3]\n0\nCompletionException ← 找不到使用者 0\n[Ada, ADA]\n逾時：true\n已取消：true，工作仍執行完：true',
    walk: ['先取得使用者，才查詢課程，因此使用 thenCompose。', '未讀數量與使用者無關，同時開始，再以 thenCombine 合併。', '訊息服務失敗時以 0 代替，其餘內容仍可顯示。', '使用者不存在屬於必要資料，錯誤一路傳到最後。', 'cancel 只改變結果狀態，不會中斷 POOL 中的工作。'],
    traps: [['在 thenApply 中再呼叫 join()', '占住執行緒，池用盡時會互相等待。改用 thenCompose。'], ['沒有設定逾時', '外部服務沒有回應時永遠不會完成。加上 orTimeout 或 completeOnTimeout。']],
    task: ['寫方法 static CompletableFuture<Integer> total(CompletableFuture<Integer> a, CompletableFuture<Integer> b)：合併相加，1 秒逾時，任何失敗都回傳 0。', c`static CompletableFuture<Integer> total(CompletableFuture<Integer> a, CompletableFuture<Integer> b) {
    return a.thenCombine(b, Integer::sum)
        .orTimeout(1, TimeUnit.SECONDS)
        .exceptionally(error -> 0);
}`, ['a.thenCombine(b, Integer::sum)', '.orTimeout(1, TimeUnit.SECONDS)', '.exceptionally(error -> 0)'], 'exceptionally 放最後，才能同時處理逾時。'],
    quiz: ['後續步驟本身也回傳 CompletableFuture，應使用哪一個？', ['thenApply', 'thenCompose', 'thenAccept', 'join'], 1, 'thenApply 會得到巢狀的 CompletableFuture<CompletableFuture<T>>。'],
    test: { cases: ['第一個來源成功時，不應使用備援。', '第一個失敗時改用備援的結果。', '兩者都失敗時，應保留兩個原因。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;

class FallbackTest {
    static <T> CompletableFuture<T> withFallback(CompletableFuture<T> primary, Supplier<CompletableFuture<T>> backup) {
        return primary.exceptionallyCompose(first -> backup.get().whenComplete((value, second) -> {
            if (second != null) {
                second.addSuppressed(first);
            }
        }));
    }

    private final AtomicInteger calls = new AtomicInteger();

    private Supplier<CompletableFuture<String>> backup(CompletableFuture<String> result) {
        return () -> {
            calls.incrementAndGet();
            return result;
        };
    }

    @Test
    void backupIsNotStartedAfterSuccess() {
        var result = withFallback(CompletableFuture.completedFuture("main"), backup(CompletableFuture.completedFuture("backup")));
        assertEquals("main", result.join());
        assertEquals(0, calls.get());
    }

    @Test
    void usesBackupAfterFailure() {
        var primary = new CompletableFuture<String>();
        var result = withFallback(primary, backup(CompletableFuture.completedFuture("backup")));
        primary.completeExceptionally(new IllegalStateException("down"));
        assertEquals("backup", result.join());
        assertEquals(1, calls.get());
    }

    @Test
    void keepsBothErrors() {
        var first = new IllegalStateException("main down");
        var second = new IllegalStateException("backup down");
        var result = withFallback(CompletableFuture.failedFuture(first), backup(CompletableFuture.failedFuture(second)));
        var error = assertThrows(CompletionException.class, result::join);
        assertSame(second, error.getCause());
        assertSame(first, second.getSuppressed()[0]);
    }
}`, debug: '結果永遠不完成時，以 isDone 逐段檢查是哪一步沒有完成，並查看執行緒池是否全部在等待。錯誤原因要由 getCause 往內層尋找。', quiz: ['為什麼備援以 Supplier 傳入，而不是直接傳 CompletableFuture？', ['語法較短', '直接傳入代表已經開始執行，成功時也會浪費呼叫', '支援泛型', '避免 null'], 1, 'Supplier 讓工作只在需要時才啟動。'] }
  },
  'virtual-threads': {
    why: '傳統的平台執行緒對應一個作業系統執行緒，每個約需 1 MB 的 stack，幾千個就是極限。網站多數時間在等待資料庫與網路，執行緒因此閒置。Java 21 的虛擬執行緒由 JVM 管理，等待時會讓出底層執行緒，能輕易建立數十萬個，並可用最簡單的同步寫法處理大量連線。\n\n使用時每個工作建立一個，不需要池：Executors.newVirtualThreadPerTaskExecutor()。它不會讓運算變快，CPU 密集工作仍應使用數量等於核心數的平台執行緒。因為執行緒不再限制同時數量，存取資料庫等有限資源時要用 Semaphore 或連線池控制。在 Java 21 至 23，於 synchronized 區塊內等待會占住底層執行緒，長時間等待改用 ReentrantLock；Java 24 起已改善。ThreadLocal 不要存放大型物件。',
    code: c`import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;

public class VirtualThreadsDemo {
    static final class LimitedClient {
        private final Semaphore permits = new Semaphore(10);
        private final AtomicInteger active = new AtomicInteger();
        private final AtomicInteger peak = new AtomicInteger();

        String load(int id) throws InterruptedException {
            permits.acquire();
            try {
                peak.accumulateAndGet(active.incrementAndGet(), Math::max);
                Thread.sleep(Duration.ofMillis(2));
                return "課程 " + id;
            } finally {
                active.decrementAndGet();
                permits.release();
            }
        }
    }

    public static void main(String[] args) throws InterruptedException, ExecutionException {
        long start = System.nanoTime();
        int completed = 0;
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<Boolean>> futures = new ArrayList<>();
            for (int task = 0; task < 10_000; task++) {
                futures.add(executor.submit(() -> {
                    Thread.sleep(Duration.ofMillis(200));
                    return Thread.currentThread().isVirtual();
                }));
            }
            for (var future : futures) {
                completed += future.get() ? 1 : 0;
            }
        }
        long millis = Duration.ofNanos(System.nanoTime() - start).toMillis();
        System.out.println(completed + " 個工作各等待 200 毫秒，總時間少於 20 秒：" + (millis < 20_000));

        var client = new LimitedClient();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<String>> futures = new ArrayList<>();
            for (int id = 0; id < 200; id++) {
                int current = id;
                futures.add(executor.submit(() -> client.load(current)));
            }
            System.out.println(futures.get(199).get() + "，同時請求不超過 10：" + (client.peak.get() <= 10));
        }

        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var interrupted = new CountDownLatch(1);
            var slow = executor.submit(() -> {
                try {
                    Thread.sleep(Duration.ofMinutes(1));
                } catch (InterruptedException error) {
                    interrupted.countDown();
                }
            });
            try {
                slow.get(50, TimeUnit.MILLISECONDS);
            } catch (TimeoutException error) {
                slow.cancel(true);
            }
            System.out.println("取消：" + slow.isCancelled() + "，工作收到中斷：" + interrupted.await(5, TimeUnit.SECONDS));
        }

        Thread thread = Thread.ofVirtual().name("import-1").start(() -> System.out.println(Thread.currentThread().getName()));
        thread.join();
    }
}`,
    out: '10000 個工作各等待 200 毫秒，總時間少於 20 秒：true\n課程 199，同時請求不超過 10：true\n取消：true，工作收到中斷：true\nimport-1',
    walk: ['一萬個工作若以 100 個平台執行緒處理，需要 20 秒；虛擬執行緒可同時等待。', 'try 結束時會等待所有工作完成。', 'Semaphore 限制同時存取數量，保護後端服務。', 'Future.cancel(true) 會中斷正在等待的虛擬執行緒，這點與 CompletableFuture 不同。', 'Spring Boot 只需設定 spring.threads.virtual.enabled=true，即可讓每個請求使用虛擬執行緒。'],
    traps: [['為虛擬執行緒建立固定大小的池', '失去優勢。每個工作建立一個，用 Semaphore 限制資源。'], ['把大量計算放到虛擬執行緒', '不會更快，還會占住底層執行緒。使用固定數量的平台執行緒。']],
    task: ['寫方法 static <T> List<T> runAll(List<Callable<T>> tasks) throws Exception：以每個工作一個虛擬執行緒執行，依原順序回傳結果。', c`static <T> List<T> runAll(List<Callable<T>> tasks) throws Exception {
    try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
        List<T> results = new ArrayList<>();
        for (Future<T> future : executor.invokeAll(tasks)) {
            results.add(future.get());
        }
        return results;
    }
}`, ['Executors.newVirtualThreadPerTaskExecutor()', 'executor.invokeAll(tasks)', 'future.get()', 'return results;'], 'invokeAll 回傳的順序與輸入相同。'],
    quiz: ['哪一種工作最適合使用虛擬執行緒？', ['影像壓縮', '同時等待大量網路回應', '計算圓周率', '排序巨大陣列'], 1, '優勢在於等待時不占用作業系統執行緒。'],
    test: { cases: ['所有工作應完成，結果順序與輸入相同。', '同時執行數量不可超過上限，且上限為 1 時依序執行。', '工作失敗時必須釋放名額，後續工作仍可執行。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

@Timeout(10)
class BoundedRunnerTest {
    record BoundedRunner(Semaphore permits) {
        <T> T call(Callable<T> task) throws Exception {
            permits.acquire();
            try {
                return task.call();
            } finally {
                permits.release();
            }
        }
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 5})
    void neverExceedsLimit(int limit) throws Exception {
        var runner = new BoundedRunner(new Semaphore(limit));
        var active = new AtomicInteger();
        var peak = new AtomicInteger();
        List<Integer> results = new ArrayList<>();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<Integer>> futures = new ArrayList<>();
            for (int task = 0; task < 50; task++) {
                int id = task;
                futures.add(executor.submit(() -> runner.call(() -> {
                    peak.accumulateAndGet(active.incrementAndGet(), Math::max);
                    Thread.sleep(1);
                    active.decrementAndGet();
                    return id;
                })));
            }
            for (var future : futures) {
                results.add(future.get());
            }
        }
        assertEquals(50, results.stream().distinct().count());
        assertEquals(49, results.get(49));
        assertTrue(peak.get() <= limit, "peak was " + peak);
    }

    @Test
    void failureReleasesPermit() throws Exception {
        var runner = new BoundedRunner(new Semaphore(1));
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var failed = executor.submit(() -> runner.call(() -> Integer.parseInt("x")));
            assertThrows(ExecutionException.class, failed::get);
            assertEquals(7, executor.submit(() -> runner.call(() -> 7)).get());
        }
    }
}`, debug: '一般的 jstack 不會列出虛擬執行緒，改用 jcmd <pid> Thread.dump_to_file -format=json 檔名。吞吐量沒有提升時，檢查是否受限於連線池，或在 synchronized 內等待。', quiz: ['沒有在 finally 釋放 Semaphore 會怎樣？', ['速度變快', '每次失敗都少一個名額，最後所有工作永遠等待', '自動恢復', '只影響紀錄'], 1, '測試在失敗後再執行一次，就能發現這個問題。'] }
  },
  'http-networking': {
    why: '呼叫其他服務時，網路隨時可能變慢、中斷或回傳錯誤，因此每個請求都要設定連線逾時與整體逾時，否則執行緒會一直等待。Java 11 起內建的 HttpClient 支援 HTTP/2 與非同步；它會重複使用連線，應共用同一個實例，不要每次建立。\n\nHttpClient 不會把 4xx、5xx 當成例外，必須自行檢查狀態碼。重試只適用於暫時性錯誤（連線失敗、429、502、503、504）以及冪等的操作；間隔逐次延長並加上隨機量，避免大家同時重試。POST 要搭配 Idempotency-Key 才能安全重送。回應大小要設上限，網址參數要編碼。使用者能影響網址時，必須防範連到內部服務（SSRF）。',
    code: c`import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Set;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

public class HttpDemo {
    static final class ApiClient {
        private static final Set<Integer> RETRYABLE = Set.of(429, 502, 503, 504);
        private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
        private final URI base;

        ApiClient(URI base) {
            this.base = base;
        }

        String get(String path, Duration timeout) throws IOException, InterruptedException {
            HttpRequest request = HttpRequest.newBuilder(base.resolve(path))
                .timeout(timeout).header("Accept", "text/plain").GET().build();
            for (int attempt = 1; ; attempt++) {
                HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
                if (response.statusCode() == 200) {
                    return response.body();
                }
                if (attempt == 3 || !RETRYABLE.contains(response.statusCode())) {
                    throw new IOException("HTTP " + response.statusCode() + "，嘗試 " + attempt + " 次");
                }
                Thread.sleep(20L << attempt); // 正式環境應更長，並加上隨機量
            }
        }
    }

    static HttpServer startServer() throws IOException {
        var calls = new AtomicInteger();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        server.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            int status = switch (path) {
                case "/flaky" -> calls.incrementAndGet() < 3 ? 503 : 200;
                case "/down" -> 503;
                case "/search", "/slow" -> 200;
                default -> 404;
            };
            if (path.equals("/slow")) {
                try {
                    Thread.sleep(500);
                } catch (InterruptedException error) {
                    Thread.currentThread().interrupt();
                }
            }
            byte[] body = (path + " " + exchange.getRequestURI().getQuery()).getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status, body.length);
            try (var out = exchange.getResponseBody()) {
                out.write(body);
            }
        });
        server.start();
        return server;
    }

    public static void main(String[] args) throws Exception {
        HttpServer server = startServer();
        try {
            var client = new ApiClient(URI.create("http://127.0.0.1:" + server.getAddress().getPort()));
            Duration timeout = Duration.ofSeconds(5);
            System.out.println(client.get("/search?q=" + URLEncoder.encode("Java & Kotlin", StandardCharsets.UTF_8), timeout));
            System.out.println("第三次成功：" + client.get("/flaky", timeout));
            for (String path : new String[] {"/down", "/none"}) {
                try {
                    client.get(path, timeout);
                } catch (IOException error) {
                    System.out.println(error.getMessage());
                }
            }
            try {
                client.get("/slow", Duration.ofMillis(100));
            } catch (HttpTimeoutException error) {
                System.out.println("逾時，停止等待");
            }
        } finally {
            server.stop(0);
        }
    }
}`,
    out: '/search q=Java+&+Kotlin\n第三次成功：/flaky null\nHTTP 503，嘗試 3 次\nHTTP 404，嘗試 1 次\n逾時，停止等待',
    walk: ['範例以 JDK 內建的伺服器模擬外部服務，因此不需要網路。', '& 若沒有編碼，會被當成下一個參數。', '503 會重試，404 則立即失敗，因為重試也不會成功。', '逾時是整個請求的上限，與連線逾時分開設定。', '正式環境的重試次數與總時間都要有上限，並記錄每次失敗。'],
    traps: [['每次請求都 HttpClient.newHttpClient()', '無法重用連線，並耗費執行緒。共用一個實例。'], ['對建立訂單的 POST 直接重試', '可能建立兩筆。使用 Idempotency-Key，由伺服器去除重複。']],
    task: ['寫方法 static boolean canRetry(String method, int status)：方法為 GET、PUT 或 DELETE，且狀態碼為 429、502、503 或 504 時回傳 true。', c`static boolean canRetry(String method, int status) {
    return Set.of("GET", "PUT", "DELETE").contains(method)
        && Set.of(429, 502, 503, 504).contains(status);
}`, ['Set.of("GET", "PUT", "DELETE").contains(method)', 'Set.of(429, 502, 503, 504).contains(status)', '&&'], '兩個條件都要成立。'],
    quiz: ['HttpClient 收到 500 回應時會怎樣？', ['拋出例外', '正常回傳，必須自行檢查 statusCode', '自動重試', '回傳 null'], 1, '只有連線失敗與逾時等情況才會拋出例外。'],
    test: { cases: ['暫時性錯誤後成功，應回傳結果。', '第一次就成功時不可等待；等待時間應逐次加倍。', '永久錯誤立即失敗；次數用盡時停止。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.function.IntSupplier;
import java.util.function.LongConsumer;
import org.junit.jupiter.api.Test;

class RetryTest {
    static int send(IntSupplier request, LongConsumer sleep) {
        for (int attempt = 1; ; attempt++) {
            int status = request.getAsInt();
            if (status < 400) {
                return attempt;
            }
            if (attempt == 4 || !(status == 429 || status >= 502 && status <= 504)) {
                throw new IllegalStateException("HTTP " + status + " after " + attempt);
            }
            sleep.accept(100L << (attempt - 1));
        }
    }

    private final List<Long> delays = new ArrayList<>();

    private int sendWith(Integer... statuses) {
        Deque<Integer> queue = new ArrayDeque<>(List.of(statuses));
        return send(queue::removeFirst, delays::add);
    }

    @Test
    void retriesTemporaryFailures() {
        assertEquals(3, sendWith(503, 429, 200));
        assertEquals(List.of(100L, 200L), delays);
    }

    @Test
    void successNeedsNoDelay() {
        assertEquals(1, sendWith(204));
        assertEquals(List.of(), delays);
    }

    @Test
    void permanentFailureStopsImmediately() {
        for (int status : new int[] {400, 404, 500}) {
            var error = assertThrows(IllegalStateException.class, () -> sendWith(status));
            assertEquals("HTTP " + status + " after 1", error.getMessage());
        }
        assertEquals(List.of(), delays);
    }

    @Test
    void givesUpAfterFourAttempts() {
        assertThrows(IllegalStateException.class, () -> sendWith(503, 503, 503, 503, 200));
        assertEquals(List.of(100L, 200L, 400L), delays);
    }
}`, debug: '以 -Djdk.httpclient.HttpClient.log=requests,headers 啟動可查看實際請求，注意不要在正式環境記錄 Authorization。先用 curl 重現，分辨是連線、憑證還是內容問題。', quiz: ['為什麼把 sleep 當成參數傳入？', ['讓程式更慢', '測試不必真的等待，並能檢查間隔', '支援多執行緒', '避免例外'], 1, '時間相關的行為應可由測試控制。'] }
  },
  'json-serialization': {
    why: 'JSON 是系統之間的契約。對外的格式應使用專用的 DTO（record 很適合），不要直接輸出 Entity：日後新增的敏感欄位會自動外洩，關聯物件還可能造成無限循環。領域物件則獨立演進，由轉換函式連接兩者。\n\n輸入要嚴格：必要欄位缺少、型別不符都應拒絕。對未知欄位要有明確決定：呼叫外部服務時通常忽略，讓對方能新增欄位；自己的寫入 API 可選擇拒絕，提早發現拼字錯誤。時間使用 ISO 8601 字串，金額以最小單位的整數或字串表示。公開後，新增可選欄位通常相容，移除或改變意義則需要新版本。Jackson 是最常用的套件；絕不可啟用依資料內容決定類別的預設型別功能，那會造成任意程式執行。',
    code: c`import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

public class JsonDemo {
    enum Level {
        BASIC, ADVANCED;

        @JsonCreator
        static Level parse(String text) {
            return valueOf(text.toUpperCase(java.util.Locale.ROOT));
        }
    }

    record CreateCourse(String title, int hours, Level level, List<String> tags) {
        CreateCourse {
            if (title == null || title.isBlank() || hours < 1) {
                throw new IllegalArgumentException("title 與 hours 必填");
            }
            tags = tags == null ? List.of() : List.copyOf(tags);
        }
    }

    record Course(long id, String title, String internalNote, Instant createdAt) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record CourseResponse(long id, String title, @JsonProperty("created_at") Instant createdAt, String subtitle) {
        static CourseResponse from(Course course) {
            return new CourseResponse(course.id(), course.title(), course.createdAt(), null);
        }
    }

    @JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
    @JsonSubTypes({@JsonSubTypes.Type(value = Paid.class, name = "paid"), @JsonSubTypes.Type(value = Failed.class, name = "failed")})
    sealed interface PaymentEvent permits Paid, Failed {}
    record Paid(long cents) implements PaymentEvent {}
    record Failed(String reason) implements PaymentEvent {}

    private static final JsonMapper MAPPER = JsonMapper.builder()
        .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
        .enable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
        .build();

    public static void main(String[] args) {
        Course course = new Course(1, "Java", "成本 500", Instant.parse("2026-09-01T00:00:00Z"));
        System.out.println(MAPPER.writeValueAsString(CourseResponse.from(course)));

        for (String json : List.of(
            "{\"title\":\"Java\",\"hours\":40,\"level\":\"basic\"}",
            "{\"title\":\"Java\",\"hours\":\"many\",\"level\":\"basic\"}",
            "{\"title\":\"Java\",\"hour\":40,\"level\":\"basic\"}",
            "{\"title\":\" \",\"hours\":40}",
            "{\"title\":")) {
            try {
                System.out.println(Objects.toString(MAPPER.readValue(json, CreateCourse.class)));
            } catch (JacksonException error) {
                System.out.println("拒絕：" + error.getClass().getSimpleName());
            }
        }

        for (String json : List.of("{\"type\":\"paid\",\"cents\":900}", "{\"type\":\"failed\",\"reason\":\"餘額不足\"}")) {
            System.out.println(switch (MAPPER.readValue(json, PaymentEvent.class)) {
                case Paid(long cents) -> "付款 " + cents;
                case Failed(String reason) -> "失敗：" + reason;
            });
        }
    }
}`,
    out: '{"id":1,"title":"Java","created_at":"2026-09-01T00:00:00Z"}\nCreateCourse[title=Java, hours=40, level=BASIC, tags=[]]\n拒絕：InvalidFormatException\n拒絕：MismatchedInputException\n拒絕：ValueInstantiationException\n拒絕：UnexpectedEndOfInputException\n付款 900\n失敗：餘額不足',
    walk: ['CourseResponse 沒有 internalNote，因此內部資料不會外洩。', 'NON_NULL 省略沒有值的 subtitle。', '拼錯的 hour 屬於未知欄位，會明確失敗，而不是把 hours 當成 0。', '建構子的檢查在解析時也會執行，錯誤被包成 Jackson 的例外。', '事件以 type 對應到固定的類別清單，安全地支援多種型別。', '範例使用 Jackson 3；Jackson 2 的 package 為 com.fasterxml.jackson.databind。'],
    traps: [['Controller 直接回傳 JPA Entity', '外洩欄位、觸發額外查詢，或造成無限循環。轉成回應 record。'], ['以 double 傳遞金額', '產生誤差。使用整數分或字串。']],
    task: ['寫 record UserResponse(long id, String name)，加入靜態方法 from(User user)，只取 user 的 id() 與 name()。', c`record UserResponse(long id, String name) {
    static UserResponse from(User user) {
        return new UserResponse(user.id(), user.name());
    }
}`, ['record UserResponse(long id, String name)', 'static UserResponse from(User user)', 'new UserResponse(user.id(), user.name())'], '回應只包含明確列出的欄位。'],
    taskPre: 'record User(long id, String name, String passwordHash) {}',
    quiz: ['為什麼不要直接把資料庫 Entity 轉成 JSON 回傳？', ['JSON 不支援類別', '新增的內部欄位可能自動外洩，且格式會隨資料表改變', '速度較慢', '無法排序'], 1, '以專用的回應型別固定對外契約。'],
    test: { cases: ['輸出的欄位名稱與格式應完全符合契約。', '可省略的欄位使用預設值；多出的欄位應忽略。', '缺少必填、型別錯誤與損壞的 JSON 都應拒絕。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

class ProfileJsonTest {
    record Profile(@JsonProperty(required = true) String name, @JsonProperty("unread_count") int unread) {
        Profile {
            if (name.isBlank()) {
                throw new IllegalArgumentException("name is required");
            }
        }
    }

    private final JsonMapper mapper = JsonMapper.builder()
        .enable(DeserializationFeature.FAIL_ON_MISSING_CREATOR_PROPERTIES)
        .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
        .build();

    private Profile read(String json) {
        return mapper.readValue(json, Profile.class);
    }

    @Test
    void writesStableContract() {
        assertEquals("{\"name\":\"Ada\",\"unread_count\":3}", mapper.writeValueAsString(new Profile("Ada", 3)));
    }

    @Test
    void ignoresFieldsAddedLater() {
        assertEquals(new Profile("Ada", 3), read("{\"name\":\"Ada\",\"unread_count\":3,\"theme\":\"dark\"}"));
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "{\"unread_count\":3}",
        "{\"name\":\" \",\"unread_count\":3}",
        "{\"name\":\"Ada\",\"unread_count\":\"many\"}",
        "{\"name\":\"Ada\"",
    })
    void rejectsInvalidDocuments(String json) {
        assertThrows(JacksonException.class, () -> read(json));
    }
}`, debug: '解析失敗的訊息包含行、欄位與路徑，先確認收到的原始內容。輸出多了欄位時，檢查 record 或類別是否新增了 getter。', quiz: ['為什麼以完整 JSON 字串驗證輸出？', ['較快', '欄位名稱或格式改變時會立即失敗，保護既有用戶端', '字串不會錯', '避免解析'], 1, '內部重新命名欄位時，最容易不小心破壞契約。'] }
  },
  'patterns-architecture': {
    why: '設計模式是常見問題的現成解法，應先有問題再選用。規則會替換時用 Strategy，把每種算法做成可傳入的物件；依設定決定建立哪種物件時用 Factory；外部套件介面不合用時，以 Adapter 轉成自己定義的介面；要疊加重試、快取等行為時用 Decorator。Java 有 lambda 之後，許多 Strategy 只需要一個函式介面。\n\n依賴反轉是更重要的原則：核心邏輯定義自己需要的介面，資料庫、付款服務等細節去實作它，因此核心不依賴任何框架，也能用替身測試。物件的組裝集中在程式進入點（composition root）。不要為只有一種實作、也不需要替換的類別預先建立介面，也避免以 Singleton 取得全域狀態，它會隱藏依賴並讓測試互相影響。',
    code: c`import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

public class PatternsDemo {
    // Strategy：可替換的規則
    @FunctionalInterface
    interface Discount {
        long apply(long cents);

        static Discount none() {
            return cents -> cents;
        }

        static Discount percent(int percent) {
            return cents -> cents * (100 - percent) / 100;
        }

        default Discount then(Discount next) {
            return cents -> next.apply(apply(cents));
        }
    }

    // Factory：由設定名稱取得規則
    static final class Discounts {
        private static final Map<String, Supplier<Discount>> RULES = Map.of(
            "none", Discount::none,
            "student", () -> Discount.percent(20),
            "coupon", () -> cents -> Math.max(0, cents - 5_000));

        static Discount of(String name) {
            var rule = RULES.get(name);
            if (rule == null) {
                throw new IllegalArgumentException("未知的折扣：" + name);
            }
            return rule.get();
        }
    }

    // 核心定義需要的介面（port）
    interface Payments {
        String charge(String user, long cents);
    }

    record Checkout(Payments payments, Discount discount) {
        String buy(String user, long cents) {
            return payments.charge(user, discount.apply(cents));
        }
    }

    // 外部套件：介面不同，也無法修改
    static final class LegacyGateway {
        int pay(Map<String, Object> request) {
            return (double) request.get("amount") > 1_000 ? -1 : 0;
        }
    }

    // Adapter：把外部介面轉成核心需要的樣子
    record LegacyPayments(LegacyGateway gateway) implements Payments {
        @Override
        public String charge(String user, long cents) {
            int code = gateway.pay(Map.of("customer", user, "amount", cents / 100.0));
            if (code != 0) {
                throw new IllegalStateException("付款被拒絕，代碼 " + code);
            }
            return user + " 已付 " + cents / 100;
        }
    }

    // Decorator：不改動原類別就加上紀錄
    record LoggedPayments(Payments inner, List<String> log) implements Payments {
        @Override
        public String charge(String user, long cents) {
            log.add("charge " + cents);
            return inner.charge(user, cents);
        }
    }

    public static void main(String[] args) {
        List<String> log = new ArrayList<>();
        Payments payments = new LoggedPayments(new LegacyPayments(new LegacyGateway()), log);
        Map<String, Discount> rules = new HashMap<>();
        rules.put("原價", Discounts.of("none"));
        rules.put("學生加折價券", Discounts.of("student").then(Discounts.of("coupon")));
        for (String name : List.of("原價", "學生加折價券")) {
            System.out.println(name + "：" + new Checkout(payments, rules.get(name)).buy("Ada", 90_000));
        }
        try {
            new Checkout(payments, Discount.none()).buy("Bo", 200_000);
        } catch (IllegalStateException error) {
            System.out.println(error.getMessage());
        }
        System.out.println(log);
        try {
            Discounts.of("vip");
        } catch (IllegalArgumentException error) {
            System.out.println(error.getMessage());
        }
    }
}`,
    out: '原價：Ada 已付 900\n學生加折價券：Ada 已付 670\n付款被拒絕，代碼 -1\n[charge 90000, charge 67000, charge 200000]\n未知的折扣：vip',
    walk: ['Discount 只有一個抽象方法，因此每種規則都能用 lambda 表示。', 'then 把兩種折扣依序組合，不需要建立新的類別。', 'Checkout 只認識 Payments，不知道舊系統的格式與錯誤代碼。', '更換付款廠商時只需新增另一個 Adapter。', 'main 是組裝物件的地方，其他類別不自行建立相依物件。'],
    traps: [['每個類別都先建立介面與 Factory', '檔案倍增卻沒有好處。出現第二種實作或需要替身時再抽出。'], ['在各處呼叫 Database.getInstance()', '依賴被隱藏，測試無法替換。由建構子傳入。']],
    task: ['寫 record CachedPrices(Prices inner, Map<String, Long> cache) implements Prices：of(String id) 以 cache.computeIfAbsent 避免重複查詢。', c`record CachedPrices(Prices inner, Map<String, Long> cache) implements Prices {
    @Override
    public long of(String id) {
        return cache.computeIfAbsent(id, inner::of);
    }
}`, ['implements Prices', '@Override', 'cache.computeIfAbsent(id, inner::of)'], '這是 Decorator：介面相同，只增加快取。'],
    taskPre: 'interface Prices { long of(String id); }',
    quiz: ['外部付款套件的方法與格式和系統不同，應使用哪一種模式？', ['Singleton', 'Adapter', 'Strategy', 'Observer'], 1, '轉換集中在一個類別，核心不受外部介面影響。'],
    test: { cases: ['一般商品應套用正確的折扣。', '折抵後最低為 0；組合順序會影響結果。', '付款失敗時不可寄送通知。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.ArrayList;
import java.util.List;
import java.util.function.LongUnaryOperator;
import org.junit.jupiter.api.Test;

class CheckoutTest {
    interface Payments {
        void charge(long cents);
    }

    record Checkout(Payments payments, LongUnaryOperator discount, List<String> messages) {
        long buy(long cents) {
            long amount = discount.applyAsLong(cents);
            payments.charge(amount);
            messages.add("paid " + amount);
            return amount;
        }
    }

    private static final LongUnaryOperator HALF = cents -> cents / 2;
    private static final LongUnaryOperator MINUS_100 = cents -> Math.max(0, cents - 100);
    private final List<String> messages = new ArrayList<>();
    private final List<Long> charged = new ArrayList<>();

    @Test
    void chargesDiscountedAmount() {
        assertEquals(500, new Checkout(charged::add, HALF, messages).buy(1000));
        assertEquals(List.of(500L), charged);
        assertEquals(List.of("paid 500"), messages);
    }

    @Test
    void discountNeverGoesBelowZero() {
        assertEquals(0, new Checkout(charged::add, MINUS_100, messages).buy(99));
    }

    @Test
    void orderOfDiscountsMatters() {
        assertEquals(400, HALF.andThen(MINUS_100).applyAsLong(1000));
        assertNotEquals(HALF.andThen(MINUS_100).applyAsLong(1000), MINUS_100.andThen(HALF).applyAsLong(1000));
    }

    @Test
    void failedPaymentSendsNothing() {
        var checkout = new Checkout(cents -> {
            throw new IllegalStateException("declined");
        }, HALF, messages);
        assertThrows(IllegalStateException.class, () -> checkout.buy(1000));
        assertEquals(List.of(), messages);
    }
}`, debug: '難以測試通常表示類別自行建立了相依物件。找出 new 與 static 呼叫，改由建構子傳入。層層包裝時，由外而內逐一移除 Decorator 縮小範圍。', quiz: ['為什麼測試中能直接以 charged::add 當成 Payments？', ['List 實作了 Payments', 'Payments 只有一個抽象方法，可用 lambda 或方法參考表示', '編譯器會忽略型別', '使用反射'], 1, '小而專一的介面讓替身非常容易建立。'] }
  },
  'profiling-performance': {
    why: '最佳化從量測開始：先定義目標（例如 p95 低於 200 毫秒），以接近真實的負載重現，用工具找出瓶頸，改一項後再比較。憑感覺修改常把時間花在不影響結果的地方。\n\nJDK 內建的 Java Flight Recorder（JFR）負擔很低，可在正式環境記錄 CPU、記憶體配置、鎖等待與 GC，再以 JDK Mission Control 或 jfr 指令分析。火焰圖中越寬的方塊代表占用越多時間。比較小段程式的速度要用 JMH，因為 JIT 會在執行一段時間後才最佳化，也可能刪除沒有使用結果的運算，直接以 nanoTime 前後相減並不可靠。最常見的瓶頸依序是：過多的資料庫查詢、不適合的資料結構、過度配置物件與鎖競爭。',
    code: c`import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import jdk.jfr.Event;
import jdk.jfr.Label;
import jdk.jfr.Name;
import jdk.jfr.Recording;
import jdk.jfr.consumer.RecordingFile;

public class ProfilingDemo {
    @Name("academy.Search")
    @Label("課程搜尋")
    static class SearchEvent extends Event {
        @Label("方法")
        String method;
        @Label("比較次數")
        long comparisons;
    }

    static long comparisons;

    record Key(int value) {
        @Override
        public boolean equals(Object other) {
            comparisons++;
            return other instanceof Key key && key.value == value;
        }

        @Override
        public int hashCode() {
            return value;
        }
    }

    static int countMatches(String method, Iterable<Key> wanted, java.util.Collection<Key> source) {
        var event = new SearchEvent();
        event.begin();
        comparisons = 0;
        int found = 0;
        for (Key key : wanted) {
            found += source.contains(key) ? 1 : 0;
        }
        event.method = method;
        event.comparisons = comparisons;
        event.commit();
        return found;
    }

    static long percentile(long[] values, int percent) {
        long[] sorted = values.clone();
        Arrays.sort(sorted);
        return sorted[Math.max(0, (int) Math.ceil(sorted.length * percent / 100.0) - 1)];
    }

    public static void main(String[] args) throws IOException {
        List<Key> source = new ArrayList<>();
        List<Key> wanted = new ArrayList<>();
        for (int value = 0; value < 2_000; value++) {
            source.add(new Key(value));
            wanted.add(new Key(value * 2));
        }
        Set<Key> index = new HashSet<>(source);

        Path file = Files.createTempFile("lesson", ".jfr");
        try (var recording = new Recording()) {
            recording.enable("academy.Search").withoutThreshold();
            recording.start();
            System.out.println(countMatches("list", wanted, source) + " " + countMatches("set", wanted, index));
            recording.stop();
            recording.dump(file);
        }
        for (var event : RecordingFile.readAllEvents(file)) {
            System.out.println(event.getString("method") + " 比較 " + event.getLong("comparisons") + " 次");
        }
        Files.delete(file);

        long[] millis = new long[100];
        Arrays.fill(millis, 20);
        Arrays.fill(millis, 94, 100, 900);
        System.out.println("平均 " + Arrays.stream(millis).average().orElse(0) + "，p50 " + percentile(millis, 50) + "，p95 " + percentile(millis, 95));
    }
}`,
    out: '1000 1000\nlist 比較 3000000 次\nset 比較 1000 次\n平均 72.8，p50 20，p95 900',
    walk: ['兩種寫法結果相同，List 需要約三百萬次比較，HashSet 只需一千次。', '自訂的 JFR 事件能和 CPU、GC 資料放在同一個時間軸。', '沒有開啟記錄時，事件的負擔幾乎可以忽略。', '平均值只有數十毫秒，但 p95 顯示有一部分請求花了 900 毫秒。', '正式環境可執行 jcmd <pid> JFR.start duration=60s filename=app.jfr，再以 jfr summary app.jfr 或 Mission Control 查看。'],
    traps: [['以迴圈前後的 nanoTime 判斷哪種寫法較快', '受 JIT 與 GC 影響。使用 JMH，並比較多次結果。'], ['只看平均回應時間', '會掩蓋少數很慢的請求。同時觀察 p95 與 p99。']],
    task: ['寫方法 static long percentile(long[] values, int percent)：複製後排序，回傳第 ceil(n × percent / 100) 個值；空陣列拋出 IllegalArgumentException。', c`static long percentile(long[] values, int percent) {
    if (values.length == 0) {
        throw new IllegalArgumentException("values must not be empty");
    }
    long[] sorted = values.clone();
    Arrays.sort(sorted);
    int rank = (int) Math.ceil(sorted.length * percent / 100.0);
    return sorted[Math.max(0, rank - 1)];
}`, ['values.length == 0', 'values.clone()', 'Arrays.sort(sorted)', 'Math.ceil(sorted.length * percent / 100.0)', 'Math.max(0, rank - 1)'], '排名由 1 開始，索引要減 1。'],
    quiz: ['為什麼不能直接用 nanoTime 比較兩段很短的程式？', ['nanoTime 不存在', 'JIT 最佳化、GC 等因素會讓結果失真', '單位太大', '只能測量字串'], 1, 'JMH 會處理暖機與避免運算被刪除等問題。'],
    test: { cases: ['百分位數應取到正確的值。', '只有一筆、百分位 0 與 100；不可改變原陣列。', '空陣列與超出範圍的百分位應拋出例外。'], code: c`import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.Arrays;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class PercentileTest {
    static long percentile(long[] values, int percent) {
        if (values.length == 0 || percent < 0 || percent > 100) {
            throw new IllegalArgumentException("invalid input");
        }
        long[] sorted = values.clone();
        Arrays.sort(sorted);
        return sorted[Math.max(0, (int) Math.ceil(sorted.length * percent / 100.0) - 1)];
    }

    @ParameterizedTest
    @CsvSource({"0, 10", "50, 50", "51, 60", "90, 90", "91, 100", "100, 100"})
    void usesNearestRank(int percent, long expected) {
        long[] values = {100, 20, 90, 40, 70, 60, 50, 80, 30, 10};
        assertEquals(expected, percentile(values, percent));
    }

    @Test
    void keepsInputUnchanged() {
        long[] values = {3, 1, 2};
        assertEquals(3, percentile(values, 95));
        assertArrayEquals(new long[] {3, 1, 2}, values);
        assertEquals(7, percentile(new long[] {7}, 1));
    }

    @Test
    void rejectsInvalidInput() {
        assertThrows(IllegalArgumentException.class, () -> percentile(new long[0], 50));
        assertThrows(IllegalArgumentException.class, () -> percentile(new long[] {1}, 101));
        assertThrows(IllegalArgumentException.class, () -> percentile(new long[] {1}, -1));
    }
}`, debug: 'CPU 不高但回應很慢時，問題多半在等待資料庫、網路或鎖，查看 JFR 的 Java Monitor Blocked 與 Socket Read 事件。CPU 滿載則從火焰圖最寬的方法著手。', quiz: ['為什麼測試要確認原陣列沒有改變？', ['節省記憶體', '方法若直接排序傳入的資料，會產生意外的副作用', '測試速度', 'JUnit 要求'], 1, '計算方法不應默默修改呼叫端的資料。'] }
  }
};
