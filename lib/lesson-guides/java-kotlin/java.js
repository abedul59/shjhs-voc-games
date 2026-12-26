import { code as c } from '../code.js';

export default {
  generics: {
    why: '泛型讓同一份程式能處理不同型別，又保留編譯期檢查。List<String> 只能放字串，取出時不必轉型；若使用沒有型別參數的原始型別 List，錯誤會延後到執行時才以 ClassCastException 出現。型別邊界 <T extends Comparable<T>> 表示 T 必須可比較，方法內才能呼叫 compareTo。\n\nList<Integer> 不是 List<Number> 的子型別，否則就能把小數放進整數清單。需要彈性時使用萬用字元，口訣是 PECS：只從中取出資料用 ? extends T，只放入資料用 ? super T。泛型在編譯後會被擦除，因此執行時無法得知 T，不能寫 new T() 或 instanceof List<String>；需要時另外傳入 Class<T> 或工廠函式。',
    code: c`import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.function.Function;

public class GenericsDemo {
    interface HasId<K> {
        K id();
    }

    record Course(String id, int hours) implements HasId<String> {}

    static final class Registry<K, T extends HasId<K>> {
        private final Map<K, T> items = new HashMap<>();

        void add(T item) {
            if (items.putIfAbsent(item.id(), item) != null) {
                throw new IllegalArgumentException("重複的編號 " + item.id());
            }
        }

        T get(K id) {
            T item = items.get(id);
            if (item == null) {
                throw new NoSuchElementException("找不到 " + id);
            }
            return item;
        }
    }

    static <T extends Comparable<? super T>> T largest(Collection<? extends T> items) {
        T best = null;
        for (T item : items) {
            if (best == null || item.compareTo(best) > 0) {
                best = item;
            }
        }
        if (best == null) {
            throw new NoSuchElementException("empty collection");
        }
        return best;
    }

    static double sum(Collection<? extends Number> numbers) {
        double total = 0;
        for (Number number : numbers) {
            total += number.doubleValue();
        }
        return total;
    }

    static <T, R> void mapInto(List<? extends T> source, Function<? super T, ? extends R> convert, Collection<? super R> target) {
        for (T item : source) {
            target.add(convert.apply(item));
        }
    }

    public static void main(String[] args) {
        Registry<String, Course> registry = new Registry<>();
        registry.add(new Course("J01", 40));
        System.out.println(registry.get("J01").hours());

        System.out.println(largest(List.of("Go", "Rust", "Java")) + " " + largest(List.of(3, 9, 5)));
        System.out.println(sum(List.of(1, 2)) + " " + sum(List.of(0.5, 1.5)));

        List<Object> target = new ArrayList<>(List.of("開始"));
        mapInto(List.of(new Course("A", 10), new Course("B", 20)), Course::hours, target);
        System.out.println(target);

        System.out.println(new ArrayList<String>().getClass() == new ArrayList<Integer>().getClass());
        for (Runnable action : List.<Runnable>of(() -> registry.get("X"), () -> registry.add(new Course("J01", 1)))) {
            try {
                action.run();
            } catch (RuntimeException error) {
                System.out.println(error.getMessage());
            }
        }
        System.out.println(List.of(new Course("A", 9), new Course("B", 3)).stream().min(Comparator.comparingInt(Course::hours)).orElseThrow().id());
    }
}`,
    out: '40\nRust 9\n3.0 2.0\n[開始, 10, 20]\ntrue\n找不到 X\n重複的編號 J01\nB',
    walk: ['Registry 限定項目必須有編號，因此可直接呼叫 item.id()。', 'sum 只取出資料，使用 extends 就能接受 Integer 與 Double 清單。', 'mapInto 的目標只放入資料，使用 super 就能放進 List<Object>。', '兩個不同型別的 ArrayList 在執行時是同一個類別，這就是型別擦除。', '編譯器會推斷型別參數，通常不必寫 GenericsDemo.<String>largest(...)。'],
    traps: [['List list = new ArrayList();', '失去型別檢查。寫成 List<String> list = new ArrayList<>();。'], ['以 @SuppressWarnings("unchecked") 消除警告', '錯誤會在別處爆發。先確認轉型安全，並把範圍縮到最小。']],
    task: ['寫泛型方法 static <T> T firstOr(List<? extends T> items, T fallback)：清單為空時回傳 fallback，否則回傳第一個。', c`static <T> T firstOr(List<? extends T> items, T fallback) {
    return items.isEmpty() ? fallback : items.get(0);
}`, ['static <T> T firstOr(', 'List<? extends T> items', 'items.isEmpty() ? fallback', 'items.get(0)'], '只從清單取出資料，因此使用 extends。'],
    quiz: ['方法只會把 Integer 放進傳入的清單，參數應宣告為什麼？', ['List<? extends Integer>', 'List<? super Integer>', 'List<Integer[]>', 'List'], 1, '這樣也能接受 List<Number> 與 List<Object>。'],
    test: { cases: ['依鍵分組後應保留原本順序。', '空清單、所有項目屬於同一組。', '鍵為 null 時應拋出例外，並指出是哪一筆。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import org.junit.jupiter.api.Test;

class GroupTest {
    static <T, K> Map<K, List<T>> groupBy(Iterable<? extends T> items, Function<? super T, ? extends K> key) {
        Map<K, List<T>> groups = new LinkedHashMap<>();
        for (T item : items) {
            K group = key.apply(item);
            if (group == null) {
                throw new IllegalArgumentException("null key for " + item);
            }
            groups.computeIfAbsent(group, ignored -> new ArrayList<>()).add(item);
        }
        return groups;
    }

    @Test
    void groupsInOriginalOrder() {
        var groups = groupBy(List.of("go", "java", "c#", "rust"), String::length);
        assertEquals(List.of(2, 4), List.copyOf(groups.keySet()));
        assertEquals(List.of("go", "c#"), groups.get(2));
    }

    @Test
    void handlesEmptyAndSingleGroup() {
        assertEquals(Map.of(), groupBy(List.<String>of(), String::length));
        assertEquals(Map.of(true, List.of(1, 2)), groupBy(List.of(1, 2), number -> true));
    }

    @Test
    void acceptsMoreGeneralKeyFunction() {
        Function<Object, String> name = value -> value.getClass().getSimpleName();
        assertEquals(Map.of("Integer", List.of(1)), groupBy(List.of(1), name));
    }

    @Test
    void reportsItemWithoutKey() {
        var error = assertThrows(IllegalArgumentException.class, () -> groupBy(List.of("a"), item -> null));
        assertEquals("null key for a", error.getMessage());
    }
}`, debug: '型別不符的訊息很長時，先把運算拆成幾個有明確型別的變數，逐步找出推斷錯誤的位置。執行時的 ClassCastException 通常來自更早的 unchecked 警告。', quiz: ['為什麼要測試 Function<Object, String>？', ['Object 較快', '確認萬用字元允許使用更通用的函式', '避免 null', '測試反射'], 1, '若參數寫成 Function<T, K>，這種呼叫就無法編譯。'] }
  },
  collections: {
    why: '選擇集合取決於需求：需要順序與索引用 List；不可重複用 Set；依鍵查找用 Map。預設使用 ArrayList、HashSet、HashMap；要保留加入順序用 LinkedHashMap，要自動排序用 TreeMap，兩端進出用 ArrayDeque。\n\n在 ArrayList 中尋找一筆需要逐一比較，HashMap 則平均只需一次，資料多時差異極大。HashMap 依靠 hashCode 與 equals，因此作為鍵的物件必須不可變。List.of 建立不可修改且不接受 null 的清單；Collections.unmodifiableList 只是檢視，來源改變它也會變。走訪時直接刪除元素會拋出 ConcurrentModificationException，請使用 removeIf。統計時善用 merge 與 computeIfAbsent。',
    code: c`import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.ConcurrentModificationException;
import java.util.Deque;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;
import java.util.Comparator;
import java.util.TreeMap;

public class CollectionsDemo {
    record Task(String name, int priority) {}

    public static void main(String[] args) {
        Map<String, Integer> counts = new TreeMap<>();
        for (String word : "to be or not to be".split(" ")) {
            counts.merge(word, 1, Integer::sum);
        }
        System.out.println(counts);

        Map<Integer, List<String>> byLength = new HashMap<>();
        for (String word : counts.keySet()) {
            byLength.computeIfAbsent(word.length(), length -> new ArrayList<>()).add(word);
        }
        System.out.println(byLength + " " + byLength.getOrDefault(9, List.of()));
        System.out.println(new LinkedHashSet<>(List.of("b", "a", "b".repeat(1).toUpperCase())));

        List<Integer> scores = new ArrayList<>(List.of(88, 41, 73, 59));
        List<Integer> view = Collections.unmodifiableList(scores);
        List<Integer> snapshot = List.copyOf(scores);
        try {
            for (Integer score : scores) {
                if (score < 60) {
                    scores.remove(score);
                }
            }
        } catch (ConcurrentModificationException error) {
            System.out.println("走訪時不可直接刪除");
        }
        scores.removeIf(score -> score < 60);
        scores.sort(Comparator.reverseOrder());
        System.out.println(scores + " " + view + " " + snapshot);

        Deque<String> history = new ArrayDeque<>();
        history.push("首頁");
        history.push("課程");
        System.out.println(history.pop() + " " + history.peek());

        var queue = new PriorityQueue<Task>(Comparator.comparingInt(Task::priority).thenComparing(Task::name));
        queue.addAll(List.of(new Task("寄信", 5), new Task("備份", 1), new Task("報表", 5)));
        StringBuilder order = new StringBuilder();
        while (!queue.isEmpty()) {
            order.append(queue.poll().name()).append(' ');
        }
        System.out.println(order);

        List<Integer> numbers = new ArrayList<>(List.of(10, 20, 30));
        numbers.remove(1);
        numbers.remove(Integer.valueOf(30));
        System.out.println(numbers);
    }
}`,
    out: '{be=2, not=1, or=1, to=2}\n{2=[be, or, to], 3=[not]} []\n[b, a, B]\n走訪時不可直接刪除\n[88, 73] [88, 73] [88, 41, 73, 59]\n課程 首頁\n備份 報表 寄信\n[10]',
    walk: ['merge 在鍵不存在時放入 1，已存在則相加。', 'TreeMap 依鍵排序；HashMap 不保證順序，需要固定順序時不可依賴它。', '刪除失敗前已移除 41，因此例外發生後資料可能處於中間狀態。', 'view 跟著 scores 改變，snapshot 保持建立時的內容。', 'remove(1) 刪除索引 1；remove(Integer.valueOf(30)) 刪除內容 30。'],
    traps: [['在迴圈中以 list.contains 檢查重複', '資料量加倍，時間變四倍。先轉成 HashSet。'], ['使用可變物件作為 HashMap 的鍵', '修改後就再也找不到。使用 record、String 等不可變型別。']],
    task: ['寫方法 static Map<String, Integer> count(List<String> words)：以 TreeMap 與 merge 統計出現次數。', c`static Map<String, Integer> count(List<String> words) {
    Map<String, Integer> counts = new TreeMap<>();
    for (String word : words) {
        counts.merge(word, 1, Integer::sum);
    }
    return counts;
}`, ['new TreeMap<>()', 'counts.merge(word, 1, Integer::sum)', 'return counts;'], 'merge 的第三個參數說明已存在時如何合併。'],
    quiz: ['需要保留加入順序並依鍵快速查找，應使用哪一個？', ['HashMap', 'LinkedHashMap', 'TreeMap', 'ArrayList'], 1, 'TreeMap 依鍵排序，HashMap 不保證順序。'],
    test: { cases: ['容量內的資料應能取回。', '讀取會更新使用順序；容量為 1。', '超過容量時移除最久沒使用的一筆，容量不可為 0。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class LruCacheTest {
    static final class LruCache<K, V> {
        private final int capacity;
        private final LinkedHashMap<K, V> items = new LinkedHashMap<>(16, 0.75f, true);

        LruCache(int capacity) {
            if (capacity < 1) {
                throw new IllegalArgumentException("capacity must be positive");
            }
            this.capacity = capacity;
        }

        V get(K key) {
            return items.get(key);
        }

        void put(K key, V value) {
            items.put(key, value);
            if (items.size() > capacity) {
                Map.Entry<K, V> oldest = items.pollFirstEntry();
                items.remove(oldest.getKey());
            }
        }

        List<K> keys() {
            return List.copyOf(items.keySet());
        }
    }

    @Test
    void evictsLeastRecentlyUsed() {
        var cache = new LruCache<String, Integer>(2);
        cache.put("a", 1);
        cache.put("b", 2);
        assertEquals(1, cache.get("a"));
        cache.put("c", 3);
        assertNull(cache.get("b"));
        assertEquals(List.of("a", "c"), cache.keys());
    }

    @Test
    void replacingDoesNotEvict() {
        var cache = new LruCache<String, Integer>(2);
        cache.put("a", 1);
        cache.put("b", 2);
        cache.put("a", 9);
        assertEquals(List.of("b", "a"), cache.keys());
        assertEquals(9, cache.get("a"));
    }

    @Test
    void worksWithCapacityOne() {
        var cache = new LruCache<String, Integer>(1);
        cache.put("a", 1);
        cache.put("b", 2);
        assertEquals(List.of("b"), cache.keys());
        assertThrows(IllegalArgumentException.class, () -> new LruCache<String, Integer>(0));
    }
}`, debug: '順序不穩定時，確認是否使用了 HashMap 或 HashSet。UnsupportedOperationException 表示修改了 List.of 等不可變集合，需先以 new ArrayList<>(...) 複製。', quiz: ['為什麼要測試「覆蓋既有的鍵」？', ['覆蓋不會增加數量，不應移除其他資料', '測試排序', '增加容量', '避免例外'], 0, '以「每次 put 都移除一筆」實作就會在此失敗。'] }
  },
  'streams-lambdas': {
    why: 'Lambda 是可傳遞的一小段行為，搭配 Function、Predicate、Supplier 等函式介面使用。Stream 把集合處理寫成「來源、轉換、結果」的管線：filter 篩選、map 轉換、collect 或 toList 收集，讀起來就是在描述要什麼。\n\n中間操作是延遲的，直到終端操作才執行，而且 findFirst 找到就會停止。一個 stream 只能使用一次。管線中的函式不應修改外部變數，否則結果難以推測，平行執行時更會出錯。toMap 遇到重複鍵會拋出例外，要指定合併方式。數值計算使用 mapToInt 等基本型別版本，避免包裝成本。parallelStream 只在資料量大、運算密集且互不影響時才可能更快，一般不使用。邏輯複雜時，普通迴圈往往更清楚。',
    code: c`import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;

public class StreamsDemo {
    record Course(String title, String category, int hours, List<String> tags) {}

    public static void main(String[] args) {
        List<Course> courses = List.of(
            new Course("Java", "語言", 40, List.of("jvm", "oop")),
            new Course("Kotlin", "語言", 30, List.of("jvm", "android")),
            new Course("Docker", "工具", 12, List.of("ops")));

        Predicate<Course> isLong = course -> course.hours() >= 30;
        System.out.println(courses.stream().filter(isLong.negate()).map(Course::title).toList());
        System.out.println(courses.stream().sorted(Comparator.comparingInt(Course::hours).reversed()).map(Course::title).collect(Collectors.joining(" > ")));

        Map<String, Integer> hours = courses.stream()
            .collect(Collectors.groupingBy(Course::category, TreeMap::new, Collectors.summingInt(Course::hours)));
        System.out.println(hours);
        System.out.println(courses.stream().collect(Collectors.partitioningBy(isLong, Collectors.counting())));
        System.out.println(courses.stream().flatMap(course -> course.tags().stream()).distinct().sorted().toList());

        var statistics = courses.stream().mapToInt(Course::hours).summaryStatistics();
        System.out.printf("%d %d %.1f%n", statistics.getSum(), statistics.getMax(), statistics.getAverage());

        String found = Stream.of("a", "bb", "ccc", "dddd")
            .peek(text -> System.out.print("[檢查 " + text + "]"))
            .filter(text -> text.length() > 1)
            .findFirst().orElse("無");
        System.out.println(" " + found);
        System.out.println(Stream.iterate(1, value -> value * 2).limit(6).toList() + " " + IntStream.rangeClosed(1, 5).sum());

        try {
            courses.stream().collect(Collectors.toMap(Course::category, Course::title));
        } catch (IllegalStateException error) {
            System.out.println("重複的鍵需要指定合併方式");
        }
        Stream<String> once = Stream.of("x");
        once.count();
        try {
            once.count();
        } catch (IllegalStateException error) {
            System.out.println("stream 只能使用一次");
        }
    }
}`,
    out: '[Docker]\nJava > Kotlin > Docker\n{工具=12, 語言=70}\n{false=1, true=2}\n[android, jvm, oop, ops]\n82 40 27.3\n[檢查 a][檢查 bb] bb\n[1, 2, 4, 8, 16, 32] 15\n重複的鍵需要指定合併方式\nstream 只能使用一次',
    walk: ['Course::title 等同 course -> course.title()。', 'groupingBy 的第三個參數說明每組如何彙總。', 'flatMap 把每門課的多個標籤攤平成一個 stream。', 'findFirst 找到 bb 就停止，ccc 與 dddd 不會檢查。', 'toList() 回傳不可修改的清單。'],
    traps: [['stream.forEach(item -> result.add(item))', '依賴外部狀態，平行時會出錯。改用 toList 或 collect。'], ['在 stream 中執行有例外或寫入資料庫的複雜流程', '錯誤難以處理。改用一般迴圈。']],
    task: ['寫方法 static List<String> longTitles(List<String> titles, int min)：篩選長度至少 min 的標題，轉成大寫並排序。', c`static List<String> longTitles(List<String> titles, int min) {
    return titles.stream()
        .filter(title -> title.length() >= min)
        .map(String::toUpperCase)
        .sorted()
        .toList();
}`, ['.filter(title -> title.length() >= min)', '.map(String::toUpperCase)', '.sorted()', '.toList()'], '依序為篩選、轉換、排序、收集。'],
    quiz: ['只有 filter 與 map、沒有終端操作的 stream 會怎樣？', ['立即執行', '什麼都不會執行', '拋出例外', '平行執行'], 1, '中間操作會延遲到終端操作時才進行。'],
    test: { cases: ['應依總分由高到低取出前幾名。', '同分時依名稱排序；要求數量大於總數。', '空清單回傳空清單；數量為負應拋出例外。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

class RankingTest {
    record Score(String name, int points) {}

    static List<String> top(List<Score> scores, int limit) {
        return scores.stream()
            .collect(Collectors.groupingBy(Score::name, Collectors.summingInt(Score::points)))
            .entrySet().stream()
            .sorted(Map.Entry.<String, Integer>comparingByValue(Comparator.reverseOrder()).thenComparing(Map.Entry.comparingByKey()))
            .limit(limit)
            .map(Map.Entry::getKey)
            .toList();
    }

    private static final List<Score> SCORES = List.of(
        new Score("Cat", 50), new Score("Ada", 30), new Score("Bo", 50), new Score("Ada", 40));

    @Test
    void sumsBeforeRanking() {
        assertEquals(List.of("Ada"), top(SCORES, 1));
    }

    @Test
    void breaksTiesByName() {
        assertEquals(List.of("Ada", "Bo", "Cat"), top(SCORES, 10));
    }

    @Test
    void handlesLimits() {
        assertEquals(List.of(), top(List.of(), 3));
        assertEquals(List.of(), top(SCORES, 0));
        assertThrows(IllegalArgumentException.class, () -> top(SCORES, -1));
    }
}`, debug: '以 peek 印出每一步的資料，只用於除錯；IntelliJ 的 Trace Current Stream Chain 可看到各步驟結果。結果順序不固定時，補上明確的次要排序條件。', quiz: ['為什麼要包含同分的資料？', ['測試加總', '沒有次要排序條件時，同分的順序可能不固定', '增加資料量', '測試空值'], 1, '規格必須說明同分如何處理。'] }
  },
  'optional-null': {
    why: 'null 表示「沒有物件」，但呼叫端看不出方法是否可能回傳 null，忘記檢查就會 NullPointerException。回傳型別寫成 Optional<T>，就明確告訴呼叫端「可能查不到」，並提供處理方式：map 轉換、filter 篩選、orElse 給預設值、orElseThrow 轉成例外。\n\nOptional 只適合作為回傳值，不要用在欄位、參數或集合元素；沒有資料的清單直接回傳空清單。避免先 isPresent 再 get，那只是換一種寫法的 null 檢查。orElse 的參數一定會先計算，成本高或有副作用時要用 orElseGet。外部傳入的必要參數以 Objects.requireNonNull 在入口檢查，內部就不必到處防範；字串比較把常數寫在左邊。',
    code: c`import java.util.HashMap;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.Optional;

public class OptionalDemo {
    record Teacher(String name, String email) {
        Optional<String> contact() {
            return Optional.ofNullable(email);
        }
    }

    record Course(String title, Teacher teacher) {
        Course {
            Objects.requireNonNull(title, "title");
        }
    }

    private static final Map<Integer, Course> COURSES = new HashMap<>();

    static Optional<Course> find(int id) {
        return Optional.ofNullable(COURSES.get(id));
    }

    static String contactOf(int id) {
        return find(id)
            .map(Course::teacher)
            .flatMap(Teacher::contact)
            .filter(email -> email.contains("@"))
            .orElse("未提供");
    }

    static String expensiveDefault() {
        System.out.print("[計算預設值]");
        return "預設";
    }

    public static void main(String[] args) {
        COURSES.put(1, new Course("Java", new Teacher("Ada", "ada@example.com")));
        COURSES.put(2, new Course("Kotlin", new Teacher("Bo", null)));
        COURSES.put(3, new Course("Go", null));
        for (int id = 1; id <= 4; id++) {
            System.out.print(contactOf(id) + " ");
        }
        System.out.println();

        System.out.println(find(1).map(Course::title).orElse(expensiveDefault()));
        System.out.println(find(1).map(Course::title).orElseGet(OptionalDemo::expensiveDefault));
        System.out.println(find(9).or(() -> find(2)).map(Course::title).orElseThrow());
        find(9).ifPresentOrElse(course -> System.out.println(course.title()), () -> System.out.println("找不到 9"));

        try {
            find(9).orElseThrow(() -> new NoSuchElementException("課程 9 不存在"));
        } catch (NoSuchElementException error) {
            System.out.println(error.getMessage());
        }
        try {
            new Course(null, null);
        } catch (NullPointerException error) {
            System.out.println("缺少必要欄位 " + error.getMessage());
        }
        String role = null;
        System.out.println("admin".equals(role) + " " + Objects.equals(role, null) + " " + Objects.requireNonNullElse(role, "guest"));
    }
}`,
    out: 'ada@example.com 未提供 未提供 未提供\n[計算預設值]Java\nJava\nKotlin\n找不到 9\n課程 9 不存在\n缺少必要欄位 title\nfalse true guest',
    walk: ['任何一步沒有值，後面的步驟都會略過，最後得到「未提供」。', '函式本身回傳 Optional 時用 flatMap，避免巢狀。', 'orElse 即使有值也會計算預設值，orElseGet 則不會。', 'Optional.ofNullable 接受 null；Optional.of 遇到 null 會拋出例外。', '"admin".equals(role) 在 role 為 null 時安全回傳 false。'],
    traps: [['optional.get() 沒有先確認', '沒有值時拋出例外。使用 orElse、orElseThrow 或 ifPresent。'], ['回傳 null 代表空清單', '呼叫端走訪時出錯。回傳 List.of()。']],
    task: ['寫方法 static Optional<Integer> parseAge(String text)：null 或格式錯誤回傳 empty；成功且在 0 到 150 之間才回傳值。', c`static Optional<Integer> parseAge(String text) {
    try {
        return Optional.of(Integer.parseInt(text)).filter(age -> age >= 0 && age <= 150);
    } catch (NumberFormatException error) {
        return Optional.empty();
    }
}`, ['Integer.parseInt(text)', '.filter(age -> age >= 0 && age <= 150)', 'catch (NumberFormatException error)', 'Optional.empty()'], 'parseInt(null) 也會拋出 NumberFormatException。'],
    quiz: ['預設值需要查詢資料庫才能取得，應使用哪一個？', ['orElse', 'orElseGet', 'get', 'isPresent'], 1, 'orElse 不論是否有值都會先執行查詢。'],
    test: { cases: ['有設定時應使用設定值。', '沒有設定或空白時使用預設值，且只在需要時計算。', '格式錯誤不可默默使用預設值，應拋出例外。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.IntSupplier;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class SettingTest {
    static int readInt(Map<String, String> settings, String key, IntSupplier fallback) {
        return Optional.ofNullable(settings.get(key))
            .map(String::strip)
            .filter(text -> !text.isEmpty())
            .map(text -> {
                try {
                    return Integer.valueOf(text);
                } catch (NumberFormatException error) {
                    throw new IllegalArgumentException(key + " must be an integer", error);
                }
            })
            .orElseGet(fallback::getAsInt);
    }

    private final AtomicInteger calls = new AtomicInteger();

    private int fallback() {
        calls.incrementAndGet();
        return 8080;
    }

    @Test
    void usesConfiguredValue() {
        assertEquals(9000, readInt(Map.of("port", " 9000 "), "port", this::fallback));
        assertEquals(0, calls.get());
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "  "})
    void blankUsesFallback(String value) {
        assertEquals(8080, readInt(Map.of("port", value), "port", this::fallback));
        assertEquals(8080, readInt(Map.of(), "port", this::fallback));
        assertEquals(2, calls.get());
    }

    @Test
    void invalidValueIsNotIgnored() {
        var error = assertThrows(IllegalArgumentException.class, () -> readInt(Map.of("port", "80a"), "port", this::fallback));
        assertEquals("port must be an integer", error.getMessage());
    }
}`, debug: 'NullPointerException 的訊息會指出哪一個變數或呼叫結果是 null，先讀完整訊息，再往前找它從哪裡來。', quiz: ['設定值格式錯誤時，為什麼不直接使用預設值？', ['預設值較慢', '會掩蓋設定錯誤，系統以非預期的值執行', '會變成 null', 'Optional 不支援'], 1, '沒有設定與設定錯誤是兩種不同情況。'] }
  },
  'io-nio': {
    why: 'java.nio.file 的 Path 表示路徑，Files 提供讀寫、複製、走訪等操作，比舊的 File 更完整，失敗時會拋出說明原因的例外。小檔案用 Files.readString，大檔案用 Files.lines 或 BufferedReader 逐行處理，避免一次載入記憶體。Files.lines 與 Files.walk 會持有檔案，必須放在 try-with-resources 中關閉。\n\n使用者提供的檔名可能包含 ../，要先 resolve 再 normalize，並確認仍在允許的資料夾內；若可能有符號連結，再以 toRealPath 檢查。寫入重要檔案時，先寫到同資料夾的暫存檔，再以 ATOMIC_MOVE 取代，中斷時就不會留下半份檔案。文字編碼預設為 UTF-8，處理其他來源的檔案時要明確指定，並注意開頭可能有 BOM。',
    code: c`import java.io.IOException;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.util.Comparator;
import java.util.List;

public class FilesDemo {
    static Path resolveInside(Path root, String name) {
        Path target = root.resolve(name).normalize();
        if (!target.startsWith(root) || target.equals(root)) {
            throw new IllegalArgumentException("不允許的路徑：" + name);
        }
        return target;
    }

    static void writeAtomically(Path target, String content) throws IOException {
        Path temporary = Files.createTempFile(target.getParent(), ".tmp-", null);
        try {
            Files.writeString(temporary, content);
            Files.move(temporary, target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(temporary);
        }
    }

    public static void main(String[] args) throws IOException {
        Path root = Files.createTempDirectory("lesson").toRealPath();
        try {
            Path scores = resolveInside(root, "scores.csv");
            writeAtomically(scores, "name,score\nAda,92\nBo,x\nCat,75\n");
            Files.writeString(scores, "Dan,60\n", StandardOpenOption.APPEND);

            int total = 0;
            try (var lines = Files.lines(scores)) {
                for (String line : (Iterable<String>) lines.skip(1)::iterator) {
                    String[] fields = line.split(",", -1);
                    if (fields.length == 2 && fields[1].matches("\\d{1,3}")) {
                        total += Integer.parseInt(fields[1]);
                    } else {
                        System.out.println("略過：" + line);
                    }
                }
            }
            System.out.println("總分 " + total + "，" + Files.size(scores) + " 位元組");

            Files.createDirectories(root.resolve("a/b"));
            Files.writeString(root.resolve("a/b/note.txt"), "筆記");
            try (var paths = Files.walk(root)) {
                System.out.println(paths.filter(Files::isRegularFile).map(path -> root.relativize(path).toString()).sorted().toList());
            }

            for (String name : List.of("../secret", "/etc/passwd", ".")) {
                try {
                    resolveInside(root, name);
                } catch (IllegalArgumentException error) {
                    System.out.println(error.getMessage());
                }
            }
            try {
                Files.readString(root.resolve("none.txt"));
            } catch (NoSuchFileException error) {
                System.out.println("找不到 " + root.relativize(Path.of(error.getFile())));
            }
            try {
                Files.createFile(scores);
            } catch (FileAlreadyExistsException error) {
                System.out.println("檔案已存在");
            }
        } finally {
            try (var paths = Files.walk(root)) {
                for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) {
                    Files.delete(path);
                }
            }
        }
    }
}`,
    out: '略過：Bo,x\n總分 227，37 位元組\n[a/b/note.txt, scores.csv]\n不允許的路徑：../secret\n不允許的路徑：/etc/passwd\n不允許的路徑：.\n找不到 none.txt\n檔案已存在',
    walk: ['resolve 遇到絕對路徑會直接採用它，因此必須檢查結果是否仍在 root 內。', 'startsWith 以路徑層級比較，不會把 /data-old 誤認為在 /data 之內。', 'Files.lines 逐行讀取，檔案再大也只占少量記憶體。', '不同的失敗原因有各自的例外，可分別處理。', '刪除資料夾前要先刪除內容，因此以相反順序處理。'],
    traps: [['Files.lines(path).toList() 沒有關閉', '檔案持續被占用，數量多時會耗盡。放進 try-with-resources。'], ['以字串相加組合路徑', '分隔符號與 ../ 都可能出錯。使用 resolve 與 normalize。']],
    task: ['寫方法 static long countNonBlank(Path path) throws IOException：以 Files.lines 計算非空白行數，並確保關閉。', c`static long countNonBlank(Path path) throws IOException {
    try (var lines = Files.lines(path)) {
        return lines.filter(line -> !line.isBlank()).count();
    }
}`, ['try (var lines = Files.lines(path))', '!line.isBlank()', '.count()'], 'try 的括號結束時會自動關閉 stream。'],
    quiz: ['為什麼先寫暫存檔，再以 ATOMIC_MOVE 取代？', ['檔案較小', '寫入途中中斷時，原檔案仍完整', '自動加密', '速度較快'], 1, '其他程式只會看到舊檔案或完整的新檔案。'],
    test: { cases: ['寫入後應能讀回相同內容，並可覆蓋。', '空內容、中文與子資料夾。', '超出資料夾的路徑應被拒絕，且外部檔案不變。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class DocumentStoreTest {
    record DocumentStore(Path root) {
        void save(String name, String content) throws IOException {
            Path target = root.resolve(name).normalize();
            if (!target.startsWith(root) || target.equals(root)) {
                throw new IllegalArgumentException("invalid name");
            }
            Files.createDirectories(target.getParent());
            Files.writeString(target, content);
        }

        String load(String name) throws IOException {
            return Files.readString(root.resolve(name));
        }
    }

    @TempDir
    Path folder;

    @ParameterizedTest
    @ValueSource(strings = {"", "中文內容", "line 1\nline 2\n"})
    void savesAndReplaces(String content) throws IOException {
        var store = new DocumentStore(folder.resolve("data"));
        store.save("a/note.txt", "old content");
        store.save("a/note.txt", content);
        assertEquals(content, store.load("a/note.txt"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"../outside.txt", "a/../../outside.txt", "/tmp/outside-lesson.txt", "", "."})
    void rejectsPathsOutsideRoot(String name) {
        var store = new DocumentStore(folder.resolve("data"));
        assertThrows(IllegalArgumentException.class, () -> store.save(name, "x"));
        assertFalse(Files.exists(folder.resolve("outside.txt")));
    }

    @Test
    void similarFolderNameIsNotInside() {
        var store = new DocumentStore(folder.resolve("data"));
        assertThrows(IllegalArgumentException.class, () -> store.save("../data-old/x.txt", "x"));
    }
}`, debug: '找不到檔案時，印出 path.toAbsolutePath()，確認目前的工作目錄。MalformedInputException 代表檔案編碼不是 UTF-8，需指定正確的 Charset。', quiz: ['@TempDir 的用途是什麼？', ['加快讀寫', '每個測試使用獨立資料夾，結束後自動清除', '壓縮檔案', '建立備份'], 1, '測試不會影響真正的檔案，也不會互相干擾。'] }
  },
  'date-time': {
    why: '日期時間要先分清概念：Instant 是時間軸上的一個瞬間，適合儲存事件發生時間；LocalDate 是沒有時區的日期，例如生日；LocalDateTime 沒有時區，無法代表確切瞬間；ZonedDateTime 加上時區規則，用於顯示與安排當地時間。原則是以 Instant 或 UTC 儲存，顯示時才轉成使用者時區。\n\n「加一天」與「加 24 小時」不同：有日光節約時間的地區，一天可能是 23 或 25 小時。Period 以年月日計算，Duration 以秒計算。未來的約會應儲存當地時間與時區名稱，因為規則可能改變。所有類別都不可變，計算後要接收回傳值。程式中不要直接呼叫 now()，改以 Clock 傳入，才能測試到期等規則。格式字串 yyyy 是年，YYYY 是週年，混用會在年底出錯。',
    code: c`import java.time.Clock;
import java.time.DateTimeException;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;

public class DateTimeDemo {
    record Coupon(Instant expiresAt) {
        boolean isValid(Clock clock) {
            return clock.instant().isBefore(expiresAt);
        }
    }

    public static void main(String[] args) {
        ZoneId taipei = ZoneId.of("Asia/Taipei");
        Instant event = Instant.parse("2026-08-31T18:30:00Z");
        var format = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
        System.out.println(event.atZone(taipei).format(format) + " " + event.atZone(ZoneId.of("America/New_York")).format(format));

        LocalDate date = LocalDate.of(2026, 1, 31);
        System.out.println(date.plusMonths(1) + " " + date.isLeapYear() + " " + date.with(TemporalAdjusters.next(DayOfWeek.MONDAY)));
        System.out.println(ChronoUnit.DAYS.between(date, LocalDate.of(2026, 3, 1)) + " " + date.until(LocalDate.of(2027, 3, 1)));

        var beforeChange = LocalDateTime.of(2026, 3, 7, 12, 0).atZone(ZoneId.of("America/New_York"));
        System.out.println(beforeChange.plusDays(1).toLocalTime() + " " + beforeChange.plusHours(24).toLocalTime());
        System.out.println(Duration.between(beforeChange, beforeChange.plusDays(1)));

        var coupon = new Coupon(Instant.parse("2026-09-01T00:00:00Z"));
        for (String now : new String[] {"2026-08-31T23:59:59Z", "2026-09-01T00:00:00Z"}) {
            System.out.print(coupon.isValid(Clock.fixed(Instant.parse(now), ZoneOffset.UTC)) + " ");
        }
        System.out.println();

        LocalDate yearEnd = LocalDate.of(2024, 12, 31);
        System.out.println(yearEnd.format(DateTimeFormatter.ofPattern("yyyy-MM-dd")) + " " + yearEnd.format(DateTimeFormatter.ofPattern("YYYY-MM-dd", java.util.Locale.GERMANY)));
        for (String text : new String[] {"2026-02-30", "2026/09/01"}) {
            try {
                LocalDate.parse(text);
            } catch (DateTimeException error) {
                System.out.println("不合法：" + text);
            }
        }
    }
}`,
    out: '2026-09-01 02:30 2026-08-31 14:30\n2026-02-28 false 2026-02-02\n29 P1Y1M1D\n12:00 13:00\nPT23H\ntrue false\n2024-12-31 2025-12-31\n不合法：2026-02-30\n不合法：2026/09/01',
    walk: ['同一個瞬間在臺北已是隔天。', '1 月 31 日加一個月是 2 月 28 日，會自動調整到月底。', '紐約 3 月 8 日進入日光節約時間：加一天仍是 12:00，加 24 小時則是 13:00。', '到期的那一刻起即失效，因此使用 isBefore。', 'YYYY 屬於週年，2024 年底會顯示成 2025。', 'P1Y1M1D 表示相差 1 年 1 個月又 1 天。'],
    traps: [['date.plusDays(1); 後直接使用 date', '物件不可變，原本的值沒有改變。要寫 date = date.plusDays(1)。'], ['以伺服器的 LocalDateTime.now() 判斷到期', '結果依主機時區而不同。使用 Instant 與 Clock。']],
    task: ['寫方法 static LocalDate dueDate(Instant orderedAt, int days)：以 Asia/Taipei 時區取得下單日期，再加上天數。', c`static LocalDate dueDate(Instant orderedAt, int days) {
    return orderedAt.atZone(ZoneId.of("Asia/Taipei")).toLocalDate().plusDays(days);
}`, ['ZoneId.of("Asia/Taipei")', '.toLocalDate()', '.plusDays(days)'], '先轉換時區，再取日期，順序不可相反。'],
    quiz: ['記錄付款完成的時間，應使用哪一種型別？', ['LocalDate', 'LocalDateTime', 'Instant', 'String'], 2, 'Instant 代表確切的瞬間，不受時區影響。'],
    test: { cases: ['一般日期應正確計算年齡。', '生日前一天、當天，以及 2 月 29 日出生者。', '出生日期在未來時應拋出例外。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class AgeTest {
    static int age(LocalDate birthday, Clock clock) {
        LocalDate today = LocalDate.now(clock);
        if (birthday.isAfter(today)) {
            throw new IllegalArgumentException("birthday is in the future");
        }
        return Period.between(birthday, today).getYears();
    }

    private static Clock at(String instant) {
        return Clock.fixed(Instant.parse(instant), ZoneId.of("Asia/Taipei"));
    }

    @ParameterizedTest
    @CsvSource({
        "2010-09-01, 2026-08-31T04:00:00Z, 15",
        "2010-09-01, 2026-09-01T04:00:00Z, 16",
        "2010-09-01, 2026-08-31T16:00:00Z, 16",
        "2008-02-29, 2026-02-28T04:00:00Z, 17",
        "2008-02-29, 2026-03-01T04:00:00Z, 18",
    })
    void countsCompletedYears(LocalDate birthday, String now, int expected) {
        assertEquals(expected, age(birthday, at(now)));
    }

    @Test
    void rejectsFutureBirthday() {
        assertThrows(IllegalArgumentException.class, () -> age(LocalDate.of(2027, 1, 1), at("2026-01-01T00:00:00Z")));
    }
}`, debug: '時間相差固定小時數，多半是時區轉換遺漏或重複。同時印出 Instant 與 ZoneId 比較。只有特定日期出錯時，檢查月底、閏年與日光節約時間。', quiz: ['2026-08-31T16:00:00Z 為什麼應算成 16 歲？', ['UTC 已是 9 月', '臺北時間已是 9 月 1 日', '四捨五入', '閏年'], 1, '日期必須以使用者所在時區判斷。'] }
  },
  'annotations-reflection': {
    why: 'Annotation 是附加在類別、方法、欄位上的中繼資料，本身不執行任何事。@Override 給編譯器檢查；@Test、@GetMapping 則由框架在執行時以反射讀取後處理。要在執行時讀到，必須宣告 @Retention(RUNTIME)，並以 @Target 限制能放在哪裡。\n\n反射可以在執行時查詢類別結構、建立物件與呼叫方法，因此框架不必事先認識你的類別。代價是失去編譯期檢查、速度較慢，也可能繞過封裝，所以一般業務程式應使用介面。反射呼叫的方法若拋出例外，會被包成 InvocationTargetException，要以 getCause 取得真正原因。絕不可依使用者輸入的名稱載入類別或呼叫方法，必須對應到允許清單。',
    code: c`import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

public class AnnotationsDemo {
    @Retention(RetentionPolicy.RUNTIME)
    @Target(ElementType.METHOD)
    @interface Command {
        String value();

        String help() default "";
    }

    @Retention(RetentionPolicy.RUNTIME)
    @Target(ElementType.RECORD_COMPONENT)
    @interface Length {
        int min() default 0;

        int max();
    }

    static final class CourseCommands {
        @Command(value = "list", help = "列出課程")
        public String list(String argument) {
            return "Java, Kotlin";
        }

        @Command("show")
        public String show(String title) {
            if (title.isEmpty()) {
                throw new IllegalArgumentException("缺少課程名稱");
            }
            return "課程：" + title;
        }

        public String secret(String argument) {
            return "不應被呼叫";
        }
    }

    static final class Dispatcher {
        private final Object target;
        private final Map<String, Method> commands = new TreeMap<>();

        Dispatcher(Object target) {
            this.target = target;
            for (Method method : target.getClass().getDeclaredMethods()) {
                Command command = method.getAnnotation(Command.class);
                if (command != null && commands.put(command.value(), method) != null) {
                    throw new IllegalStateException("重複的指令：" + command.value());
                }
            }
        }

        String run(String name, String argument) {
            Method method = commands.get(name);
            if (method == null) {
                return "沒有指令 " + name + "，可用：" + commands.keySet();
            }
            try {
                return (String) method.invoke(target, argument);
            } catch (InvocationTargetException error) {
                return "錯誤：" + error.getCause().getMessage();
            } catch (IllegalAccessException error) {
                throw new IllegalStateException(error);
            }
        }
    }

    record CourseInput(@Length(min = 2, max = 10) String title, String note) {}

    static List<String> validate(Record input) {
        List<String> errors = new ArrayList<>();
        for (var component : input.getClass().getRecordComponents()) {
            Length rule = component.getAnnotation(Length.class);
            if (rule == null) {
                continue;
            }
            try {
                int length = String.valueOf(component.getAccessor().invoke(input)).length();
                if (length < rule.min() || length > rule.max()) {
                    errors.add(component.getName() + " 長度須為 " + rule.min() + " 到 " + rule.max());
                }
            } catch (ReflectiveOperationException error) {
                throw new IllegalStateException(error);
            }
        }
        return errors;
    }

    public static void main(String[] args) {
        Dispatcher dispatcher = new Dispatcher(new CourseCommands());
        System.out.println(dispatcher.run("list", ""));
        System.out.println(dispatcher.run("show", "Java"));
        System.out.println(dispatcher.run("show", ""));
        System.out.println(dispatcher.run("secret", ""));
        System.out.println(validate(new CourseInput("J", "")) + " " + validate(new CourseInput("Java", "")));
    }
}`,
    out: 'Java, Kotlin\n課程：Java\n錯誤：缺少課程名稱\n沒有指令 secret，可用：[list, show]\n[title 長度須為 2 到 10] []',
    walk: ['Command 只記錄名稱與說明，真正的行為由 Dispatcher 執行。', '建立時就掃描並檢查重複，執行時只需查表。', '沒有標註的 secret 即使是 public 也無法透過指令呼叫。', '方法拋出的例外包在 InvocationTargetException 中，以 getCause 取出。', '欄位驗證與路由框架都使用相同原理。'],
    traps: [['自訂 annotation 讀不到', '預設只保留到 class 檔。加上 @Retention(RetentionPolicy.RUNTIME)。'], ['Class.forName(request.getParameter("type"))', '攻擊者可載入任意類別。使用 Map 對應允許的項目。']],
    task: ['宣告 annotation @interface Table：執行時可讀取，只能標在類別上，有一個字串屬性 value。', c`@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.TYPE)
@interface Table {
    String value();
}`, ['@Retention(RetentionPolicy.RUNTIME)', '@Target(ElementType.TYPE)', '@interface Table', 'String value();'], '屬性的寫法類似沒有內容的方法。'],
    taskNoRun: true,
    quiz: ['在方法加上自訂的 @Audit，但沒有其他程式，會發生什麼？', ['自動寫入紀錄', '什麼都不會發生', '編譯錯誤', '方法無法呼叫'], 1, 'Annotation 只是資料，需要有程式讀取並處理。'],
    test: { cases: ['標註的方法應被找到並執行。', '沒有標註的方法不執行；一個方法失敗不影響其他。', '測試方法失敗時，應取得真正的原因而不是包裝例外。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;

import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.util.Map;
import java.util.TreeMap;
import org.junit.jupiter.api.Test;

class MiniRunnerTest {
    @Retention(RetentionPolicy.RUNTIME)
    @interface Check {
    }

    static Map<String, String> run(Object target) throws IllegalAccessException {
        Map<String, String> results = new TreeMap<>();
        for (Method method : target.getClass().getDeclaredMethods()) {
            if (!method.isAnnotationPresent(Check.class)) {
                continue;
            }
            try {
                method.invoke(target);
                results.put(method.getName(), "passed");
            } catch (InvocationTargetException error) {
                results.put(method.getName(), "failed: " + error.getCause().getMessage());
            }
        }
        return results;
    }

    static class Sample {
        int helperCalls;

        @Check
        void good() {
        }

        @Check
        void bad() {
            throw new IllegalStateException("wrong total");
        }

        void helper() {
            helperCalls++;
        }
    }

    @Test
    void runsOnlyAnnotatedMethods() throws IllegalAccessException {
        var sample = new Sample();
        assertEquals(Map.of("good", "passed", "bad", "failed: wrong total"), run(sample));
        assertEquals(0, sample.helperCalls);
    }

    @Test
    void objectWithoutChecks() throws IllegalAccessException {
        assertEquals(Map.of(), run(new Object()));
    }
}`, debug: '找不到標註時，依序檢查 Retention、Target 與查詢的位置；getMethods 只含公開方法，getDeclaredMethods 只含本類別宣告的方法。InaccessibleObjectException 表示模組沒有開放反射。', quiz: ['為什麼錯誤要由 getCause() 取得？', ['比較快', '反射會把原始例外包進 InvocationTargetException', '避免 null', '隱藏訊息'], 1, '直接顯示外層例外，看不到真正的原因。'] }
  },
  'packages-modules': {
    why: 'package 避免名稱衝突並控制可見性：沒有寫 public 的類別與方法只在同一個 package 內可用。依功能分組（academy.enrollment、academy.billing）比依技術分層更容易維護，因為相關程式放在一起，對外只需公開少數類別。\n\nJava 模組（module-info.java）再加一層：exports 列出可供外部使用的 package，其餘即使是 public 也無法從外面使用；requires 宣告需要哪些模組，缺少時啟動就會失敗，而不是執行到一半才發現。開放給框架反射使用時加上 opens。provides 與 uses 可讓實作在執行時以 ServiceLoader 載入。一般應用程式不一定需要模組，函式庫與需要以 jlink 製作精簡執行環境時最有價值。package 之間不可互相循環依賴。',
    raw: true,
    code: c`// core/module-info.java
module academy.core {
    exports academy.core.api;
    uses academy.core.api.Pricing;
}
// core/academy/core/api/Pricing.java
package academy.core.api;

public interface Pricing {
    int price(int hours);
}
// core/academy/core/api/Catalog.java
package academy.core.api;

import academy.core.internal.TitleRules;
import java.util.ServiceLoader;

public final class Catalog {
    public String describe(String title, int hours) {
        Pricing pricing = ServiceLoader.load(Pricing.class).findFirst()
            .orElseThrow(() -> new IllegalStateException("沒有安裝計價模組"));
        return TitleRules.clean(title) + " " + pricing.price(hours) + " 元";
    }
}
// core/academy/core/internal/TitleRules.java
package academy.core.internal;

public final class TitleRules {
    private TitleRules() {
    }

    public static String clean(String title) {
        return title.strip();
    }
}
// pricing/module-info.java
module academy.pricing {
    requires academy.core;
    provides academy.core.api.Pricing with academy.pricing.HourlyPricing;
}
// pricing/academy/pricing/HourlyPricing.java
package academy.pricing;

import academy.core.api.Pricing;

public final class HourlyPricing implements Pricing {
    @Override
    public int price(int hours) {
        return hours * 100;
    }
}
// app/module-info.java
module academy.app {
    requires academy.core;
}
// app/academy/app/Main.java
package academy.app;

import academy.core.api.Catalog;

public final class Main {
    public static void main(String[] args) {
        System.out.println(new Catalog().describe(" Java ", 9));
    }
}
// broken/Peek.java
import academy.core.internal.TitleRules;

class Peek {
    String title = TitleRules.clean(" x ");
}
// build.sh
set -e
for name in core pricing app; do
  javac -encoding UTF-8 -p mods -d mods/academy.$name $(find $name -name '*.java')
done`,
    out: '$ bash build.sh\n$ java -Dstdout.encoding=UTF-8 -p mods -m academy.app/academy.app.Main\nJava 900 元\n$ java -p mods --describe-module academy.core | grep -v "^academy"\nexports academy.core.api\nrequires java.base mandated\nuses academy.core.api.Pricing\ncontains academy.core.internal\n$ javac -encoding UTF-8 -p mods --add-modules academy.core -d tmp broken/Peek.java 2>&1 | head -1\nbroken/Peek.java:1: error: package academy.core.internal is not visible\n$ rm -r mods/academy.pricing; java -Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8 -p mods -m academy.app/academy.app.Main 2>&1 | head -1\nException in thread "main" java.lang.IllegalStateException: 沒有安裝計價模組',
    walk: ['每個模組各有 module-info.java，依相依順序編譯。', 'TitleRules 雖是 public，但 internal 沒有 exports，其他模組無法使用。', 'app 不知道 HourlyPricing 的存在，由 ServiceLoader 在執行時找到實作。', 'uses 宣告會載入哪種服務，provides 宣告由誰提供。', '移除計價模組後，程式會指出缺少實作。'],
    traps: [['所有類別都宣告 public', '內部細節被外部使用，日後難以修改。預設不寫修飾詞，需要時才公開。'], ['package 名稱與資料夾不一致', '編譯或執行時找不到類別。package academy.core 必須放在 academy/core/。']],
    task: ['寫 module-info.java 內容：模組 academy.report 需要 java.sql 與 academy.core，只公開 academy.report.api。', c`module academy.report {
    requires java.sql;
    requires academy.core;
    exports academy.report.api;
}`, ['module academy.report {', 'requires java.sql;', 'requires academy.core;', 'exports academy.report.api;'], '一行宣告一項，以分號結尾。'],
    taskNoRun: true,
    quiz: ['模組中的 public 類別，所在 package 沒有 exports，其他模組可以使用嗎？', ['可以', '不可以', '只有繼承時可以', '只能讀取欄位'], 1, 'exports 決定模組對外的公開範圍。'],
    test: { alone: true, cases: ['單向相依應判定為沒有循環。', '沒有任何相依、菱形相依都不算循環。', '直接或間接循環應指出經過的路徑。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;

class DependencyCycleTest {
    static List<String> findCycle(Map<String, List<String>> dependencies) {
        Set<String> finished = new HashSet<>();
        for (String name : dependencies.keySet().stream().sorted().toList()) {
            List<String> cycle = visit(name, dependencies, new ArrayList<>(), finished);
            if (!cycle.isEmpty()) {
                return cycle;
            }
        }
        return List.of();
    }

    private static List<String> visit(String name, Map<String, List<String>> dependencies, List<String> path, Set<String> finished) {
        int seenAt = path.indexOf(name);
        path.add(name);
        if (seenAt >= 0) {
            return List.copyOf(path.subList(seenAt, path.size()));
        }
        if (!finished.contains(name)) {
            for (String next : dependencies.getOrDefault(name, List.of())) {
                List<String> cycle = visit(next, dependencies, path, finished);
                if (!cycle.isEmpty()) {
                    return cycle;
                }
            }
            finished.add(name);
        }
        path.removeLast();
        return List.of();
    }

    @Test
    void acceptsOneWayDependencies() {
        assertEquals(List.of(), findCycle(Map.of()));
        assertEquals(List.of(), findCycle(Map.of("app", List.of("core", "pricing"), "pricing", List.of("core"))));
    }

    @Test
    void reportsPath() {
        assertEquals(List.of("a", "b", "c", "a"), findCycle(Map.of("a", List.of("b"), "b", List.of("c"), "c", List.of("a"))));
        assertEquals(List.of("b", "b"), findCycle(Map.of("a", List.of("b"), "b", List.of("b"))));
    }
}`, debug: '以 java --describe-module 查看模組內容，以 jdeps 列出實際依賴。「package is not visible」代表缺少 requires 或 exports；反射失敗則需要 opens。', quiz: ['菱形相依（app 與 pricing 都依賴 core）算是循環嗎？', ['是', '不是，因為無法從 core 回到起點', '只有三個以上才是', '取決於順序'], 1, '只記錄「看過就算循環」的錯誤實作會在此失敗。'] }
  },
  'jdbc-sql': {
    why: 'JDBC 是 Java 存取關聯式資料庫的標準介面，JPA 等工具都建立在它之上。值一律以 PreparedStatement 的 ? 傳入，資料庫會把它當成純資料，因此能防止 SQL injection；欄位名稱與排序無法用 ?，要以允許清單對應。Connection、Statement、ResultSet 都要用 try-with-resources 關閉。\n\n多個必須同時成立的操作放在同一個交易：setAutoCommit(false)，成功 commit，失敗 rollback。扣除名額這類操作要把條件寫進 UPDATE，再檢查影響筆數，才能避免同時請求造成超賣。正式環境使用 HikariCP 等連線池，因為建立連線很慢；池的大小以資料庫能承受的數量為準。大量寫入使用 addBatch。數字欄位可能為 NULL 時，getInt 會得到 0，要搭配 wasNull 或 getObject。',
    code: c`import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.SQLIntegrityConstraintViolationException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public class JdbcDemo {
    record Course(long id, String title, int seats, Integer hours) {}

    private static final Map<String, String> SORTS = Map.of("title", "title", "newest", "id DESC");

    static List<Course> search(Connection connection, String keyword, String sort) throws SQLException {
        String order = SORTS.get(sort);
        if (order == null) {
            throw new IllegalArgumentException("unknown sort: " + sort);
        }
        String sql = "SELECT id, title, seats, hours FROM courses WHERE title LIKE ? ORDER BY " + order;
        try (PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, "%" + keyword + "%");
            List<Course> courses = new ArrayList<>();
            try (var rows = statement.executeQuery()) {
                while (rows.next()) {
                    courses.add(new Course(rows.getLong("id"), rows.getString("title"), rows.getInt("seats"), rows.getObject("hours", Integer.class)));
                }
            }
            return courses;
        }
    }

    static void enroll(Connection connection, long courseId, String student) throws SQLException {
        connection.setAutoCommit(false);
        try (var reserve = connection.prepareStatement("UPDATE courses SET seats = seats - 1 WHERE id = ? AND seats > 0");
             var insert = connection.prepareStatement("INSERT INTO enrollments (course_id, student) VALUES (?, ?)")) {
            reserve.setLong(1, courseId);
            if (reserve.executeUpdate() != 1) {
                throw new IllegalStateException("沒有名額");
            }
            insert.setLong(1, courseId);
            insert.setString(2, student);
            insert.executeUpdate();
            connection.commit();
        } catch (SQLException | RuntimeException error) {
            connection.rollback();
            throw error;
        } finally {
            connection.setAutoCommit(true);
        }
    }

    public static void main(String[] args) throws SQLException {
        // 需要將 H2 資料庫的 jar 加入 classpath；正式環境改為 PostgreSQL 或 MySQL 的網址與連線池
        try (Connection connection = DriverManager.getConnection("jdbc:h2:mem:lesson")) {
            try (var statement = connection.createStatement()) {
                statement.execute("CREATE TABLE courses (id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, title VARCHAR(50) NOT NULL, seats INT NOT NULL, hours INT)");
                statement.execute("CREATE TABLE enrollments (course_id BIGINT NOT NULL REFERENCES courses (id), student VARCHAR(50) NOT NULL, UNIQUE (course_id, student))");
            }
            try (var insert = connection.prepareStatement("INSERT INTO courses (title, seats, hours) VALUES (?, ?, ?)")) {
                for (Object[] row : new Object[][] {{"Java", 2, 40}, {"Kotlin", 0, null}, {"JavaScript", 9, 20}}) {
                    for (int index = 0; index < row.length; index++) {
                        insert.setObject(index + 1, row[index]);
                    }
                    insert.addBatch();
                }
                System.out.println("批次新增 " + insert.executeBatch().length + " 筆");
            }
            System.out.println(search(connection, "Java", "newest").stream().map(Course::title).toList());
            System.out.println(search(connection, "' OR 1=1 --", "title") + " " + search(connection, "Kotlin", "title"));

            for (Object[] attempt : new Object[][] {{1L, "Ada"}, {1L, "Ada"}, {2L, "Bo"}}) {
                try {
                    enroll(connection, (Long) attempt[0], (String) attempt[1]);
                    System.out.println("報名成功");
                } catch (SQLIntegrityConstraintViolationException error) {
                    System.out.println("重複報名，剩餘名額 " + search(connection, "Java", "title").get(0).seats());
                } catch (IllegalStateException error) {
                    System.out.println(error.getMessage());
                }
            }
        }
    }
}`,
    out: '批次新增 3 筆\n[JavaScript, Java]\n[] [Course[id=2, title=Kotlin, seats=0, hours=null]]\n報名成功\n重複報名，剩餘名額 1\n沒有名額',
    walk: ['注入字串只被當成搜尋文字，因此找不到資料。', '重複報名時，已扣除的名額隨交易還原，仍為 1。', 'getObject 讓 NULL 保持為 null，不會變成 0。', 'addBatch 一次送出多筆，減少網路往返。', 'SQLIntegrityConstraintViolationException 可轉成「已報名」的訊息。'],
    traps: [['"WHERE id = " + id 組合 SQL', '造成 SQL injection。使用 ? 與 setLong。'], ['先 SELECT 名額再 UPDATE', '同時請求會超賣。把 seats > 0 寫進 UPDATE 並檢查筆數。']],
    task: ['寫方法 static boolean rename(Connection connection, long id, String title) throws SQLException：以預備語句更新 courses 的 title，回傳是否更新一筆。', c`static boolean rename(Connection connection, long id, String title) throws SQLException {
    try (var statement = connection.prepareStatement("UPDATE courses SET title = ? WHERE id = ?")) {
        statement.setString(1, title);
        statement.setLong(2, id);
        return statement.executeUpdate() == 1;
    }
}`, ['connection.prepareStatement(', 'UPDATE courses SET title = ? WHERE id = ?', 'statement.setString(1, title)', 'statement.setLong(2, id)', 'executeUpdate() == 1'], '參數編號由 1 開始。'],
    taskPre: 'import java.sql.*;',
    quiz: ['為什麼以 executeUpdate() 的回傳值判斷是否成功？', ['取得新編號', '它是影響的筆數，0 代表條件不符', '它是執行時間', '避免例外'], 1, 'UPDATE 沒有符合的資料並不會拋出例外。'],
    test: { cases: ['轉帳後總額應保持不變。', '剛好轉出全部餘額。', '餘額不足或帳號不存在時，所有餘額都不可改變。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class TransferTest {
    static void transfer(Connection connection, long from, long to, long cents) throws SQLException {
        connection.setAutoCommit(false);
        try (var update = connection.prepareStatement("UPDATE accounts SET balance = balance + ? WHERE id = ? AND balance + ? >= 0")) {
            for (long[] change : new long[][] {{to, cents}, {from, -cents}}) {
                update.setLong(1, change[1]);
                update.setLong(2, change[0]);
                update.setLong(3, change[1]);
                if (update.executeUpdate() != 1) {
                    throw new IllegalStateException("cannot update account " + change[0]);
                }
            }
            connection.commit();
        } catch (SQLException | RuntimeException error) {
            connection.rollback();
            throw error;
        } finally {
            connection.setAutoCommit(true);
        }
    }

    private Connection connection;

    @BeforeEach
    void open() throws SQLException {
        connection = DriverManager.getConnection("jdbc:h2:mem:");
        try (var statement = connection.createStatement()) {
            statement.execute("CREATE TABLE accounts (id BIGINT PRIMARY KEY, balance BIGINT NOT NULL)");
            statement.execute("INSERT INTO accounts VALUES (1, 100), (2, 50)");
        }
    }

    @AfterEach
    void close() throws SQLException {
        connection.close();
    }

    private long balance(long id) throws SQLException {
        try (var statement = connection.createStatement(); var rows = statement.executeQuery("SELECT balance FROM accounts WHERE id = " + id)) {
            rows.next();
            return rows.getLong(1);
        }
    }

    @ParameterizedTest
    @CsvSource({"1, 99, 51", "100, 0, 150"})
    void movesMoney(long cents, long first, long second) throws SQLException {
        transfer(connection, 1, 2, cents);
        assertEquals(first, balance(1));
        assertEquals(second, balance(2));
    }

    @ParameterizedTest
    @CsvSource({"1, 2, 101", "1, 9, 10", "9, 2, 10"})
    void failureChangesNothing(long from, long to, long cents) throws SQLException {
        assertThrows(IllegalStateException.class, () -> transfer(connection, from, to, cents));
        assertEquals(100, balance(1));
        assertEquals(50, balance(2));
        assertTrue(connection.getAutoCommit());
    }
}`, debug: '「No suitable driver」代表 classpath 缺少資料庫驅動程式。連線逐漸耗盡時，尋找沒有關閉的 Connection，HikariCP 可開啟 leakDetectionThreshold。', quiz: ['為什麼要測試轉入不存在的帳號？', ['檢查速度', '確認前後兩步驟都能完整還原', '測試登入', '建立新帳號'], 1, '只測餘額不足，可能漏掉其他失敗路徑。'] }
  }
};
