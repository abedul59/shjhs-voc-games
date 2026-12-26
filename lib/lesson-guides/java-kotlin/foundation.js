import { code as c } from '../code.js';

export default {
  'jvm-toolchain': {
    why: 'Java 與 Kotlin 原始碼不會直接變成機器碼，而是編譯成 bytecode（.class 檔），由 JVM 載入執行。JVM 先解譯，再把常執行的部分即時編譯（JIT）成機器碼，所以同一份成品能在 Windows、macOS 與 Linux 執行，且執行一段時間後會變快。\n\nJDK 包含編譯器 javac、執行工具 java、打包工具 jar 與診斷工具；只有執行環境時無法編譯。選擇版本時優先使用長期支援版（LTS），例如 21 或 25。較新版本編譯的 class 不能在較舊的 JVM 執行，需以 --release 指定目標版本。專案大到需要套件時，再交給 Gradle 或 Maven 管理。classpath 告訴 JVM 到哪裡尋找類別。',
    code: c`public class ToolchainCheck {
    public static void main(String[] args) {
        int feature = Runtime.version().feature();
        System.out.println("支援 Java 21 語法：" + (feature >= 21));
        System.out.println("參數數量：" + args.length);
        System.out.println("類別檔版本：" + classFileVersion());
        System.out.println("載入 String 的載入器：" + String.class.getClassLoader());
        System.out.println("載入本程式的載入器：" + ToolchainCheck.class.getClassLoader().getName());
        System.out.println("有設定上限的記憶體：" + (Runtime.getRuntime().maxMemory() > 0));
    }

    /** class 檔第 7、8 個位元組是主版本；Java 21 為 65。 */
    private static int classFileVersion() {
        try (var in = ToolchainCheck.class.getResourceAsStream("ToolchainCheck.class")) {
            byte[] header = in.readNBytes(8);
            return (header[6] & 0xff) << 8 | header[7] & 0xff;
        } catch (java.io.IOException error) {
            throw new java.io.UncheckedIOException(error);
        }
    }
}`,
    out: '支援 Java 21 語法：true\n參數數量：0\n類別檔版本：65\n載入 String 的載入器：null\n載入本程式的載入器：app\n有設定上限的記憶體：true',
    walk: ['存成 ToolchainCheck.java，檔名必須與 public 類別相同。', '執行 javac --release 21 ToolchainCheck.java 產生 .class，再執行 java ToolchainCheck，不加副檔名。', '主版本 65 代表 Java 21；用 Java 17 執行會出現 UnsupportedClassVersionError。', 'String 由 JVM 內建的 bootstrap 載入器載入，因此顯示 null；自己的程式由 app 載入器從 classpath 載入。', '小程式可直接執行 java ToolchainCheck.java，由工具在記憶體中編譯。'],
    traps: [['執行 java Main.class', 'java 後面要寫類別名稱。改為 java Main；有 package 時寫完整名稱，例如 java academy.Main。'], ['javac 與 java 版本不同', '可能無法執行。以 javac -version 與 java -version 確認，並檢查 JAVA_HOME。']],
    task: ['寫方法 static boolean supports(int current, int required)：目前版本大於或等於需求版本，且需求版本大於 0 時回傳 true。', c`static boolean supports(int current, int required) {
    return required > 0 && current >= required;
}`, ['required > 0', 'current >= required'], '兩個條件以 && 連接。'],
    quiz: ['出現 UnsupportedClassVersionError 代表什麼？', ['記憶體不足', 'class 由較新的 JDK 編譯，目前的 JVM 較舊', '找不到類別', '語法錯誤'], 1, '更新執行環境，或以 --release 指定較舊的目標版本重新編譯。'],
    test: { cases: ['合法的版本字串應取得主版本。', '舊格式 1.8 與只有主版本的 25。', '空字串與非數字應拋出例外。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class JavaVersionTest {
    static int major(String version) {
        String[] parts = version.split("[.\\-+]");
        int first = Integer.parseInt(parts[0]);
        return first == 1 && parts.length > 1 ? Integer.parseInt(parts[1]) : first;
    }

    @ParameterizedTest
    @CsvSource({"21.0.4, 21", "25, 25", "1.8.0_402, 8", "26-ea, 26", "17.0.12+7, 17"})
    void readsMajorVersion(String version, int expected) {
        assertEquals(expected, major(version));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "java", "-21"})
    void rejectsInvalidVersion(String version) {
        assertThrows(NumberFormatException.class, () -> major(version));
    }
}`, debug: '找不到類別（ClassNotFoundException）時，先確認執行位置與 package 對應的資料夾，再以 java -cp 指定 classpath。版本不符則執行 javap -v 類別名稱，查看 major version。', quiz: ['為什麼要測試 1.8.0_402？', ['它最快', 'Java 8 以前的版本字串以 1. 開頭，格式不同', '它是最新版', '測試小數'], 1, '只取第一個數字會誤判為 Java 1。'] }
  },
  'java-types': {
    why: 'Java 的型別分為兩類。基本型別（int、long、double、boolean、char 等）直接存放數值；參考型別（String、陣列、類別）存放指向物件的參考，可以是 null。把 a 指定給 b 時，前者複製數值，後者只複製參考，兩個變數指向同一個物件。\n\nint 為 32 位元，超過約 21 億會無聲溢位；數量可能很大時用 long，並以 Math.addExact 偵測溢位。double 是二進位小數，0.1 + 0.2 不等於 0.3，因此金額要用整數的最小單位或 BigDecimal。整數相除會捨去小數。Integer 是 int 的包裝物件，用 == 比較的是是否為同一個物件，必須使用 equals。var 由右側推斷型別，仍是固定型別。',
    code: c`import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Arrays;

public class TypesDemo {
    public static void main(String[] args) {
        int first = 10;
        int copy = first;
        copy++;
        int[] scores = {80, 90};
        int[] same = scores;
        same[0] = 0;
        System.out.println(first + " " + copy + " " + Arrays.toString(scores));

        System.out.println(Integer.MAX_VALUE + 1);
        System.out.println(Integer.MAX_VALUE + 1L);
        try {
            Math.addExact(Integer.MAX_VALUE, 1);
        } catch (ArithmeticException error) {
            System.out.println("偵測到溢位：" + error.getMessage());
        }

        System.out.println(7 / 2 + " " + 7 / 2.0 + " " + -7 % 3 + " " + Math.floorMod(-7, 3));
        System.out.println(0.1 + 0.2 == 0.3);
        BigDecimal price = new BigDecimal("19.99");
        System.out.println(price.multiply(new BigDecimal("1.05")).setScale(2, RoundingMode.HALF_UP));
        System.out.println(new BigDecimal("1.0").equals(new BigDecimal("1.00")) + " " + new BigDecimal("1.0").compareTo(new BigDecimal("1.00")));

        Integer a = 1000;
        Integer b = 1000;
        System.out.println((a == b) + " " + a.equals(b));
        System.out.println((int) 3.99 + " " + (byte) 200 + " " + (char) ('A' + 1) + " " + ('A' + 1));
        var total = 1_000_000L * 5;
        System.out.println(total);
    }
}`,
    out: '10 11 [0, 90]\n-2147483648\n2147483648\n偵測到溢位：integer overflow\n3 3.5 -1 2\nfalse\n20.99\nfalse 0\nfalse true\n3 -56 B 66\n5000000',
    walk: ['copy 是獨立的數值；same 與 scores 指向同一個陣列。', '加上 L 使運算以 long 進行，就不會溢位。', '-7 % 3 為 -1，需要非負餘數時用 Math.floorMod。', 'BigDecimal 要由字串建立；equals 會比較小數位數，因此數值比較使用 compareTo。', '強制轉型 (byte) 200 只保留低 8 位元，結果為 -56。'],
    traps: [['new BigDecimal(0.1)', '保留 double 的誤差。改用 new BigDecimal("0.1") 或 BigDecimal.valueOf(0.1)。'], ['Integer 物件以 == 比較', '小數字可能剛好為 true，大數字卻是 false。使用 equals。']],
    task: ['寫方法 static long totalCents(int price, int quantity)：先轉成 long 再相乘；quantity 為負時拋出 IllegalArgumentException。', c`static long totalCents(int price, int quantity) {
    if (quantity < 0) {
        throw new IllegalArgumentException("quantity must not be negative");
    }
    return (long) price * quantity;
}`, ['quantity < 0', 'throw new IllegalArgumentException(', '(long) price * quantity'], '寫成 (long) (price * quantity) 就太晚了，相乘時已經溢位。'],
    quiz: ['int a = 7 / 2; 的結果是什麼？', ['3.5', '3', '4', '編譯錯誤'], 1, '兩個整數相除會捨去小數部分。'],
    test: { cases: ['一般金額應平均分配，總和不變。', '無法整除、人數大於金額、金額為 0。', '人數為 0 或負數時應拋出例外。'], code: c`import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.Arrays;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class SplitTest {
    static long[] split(long cents, int people) {
        if (people <= 0 || cents < 0) {
            throw new IllegalArgumentException("invalid amount or people");
        }
        long[] shares = new long[people];
        Arrays.fill(shares, cents / people);
        for (int index = 0; index < cents % people; index++) {
            shares[index]++;
        }
        return shares;
    }

    @Test
    void givesRemainderToFirstPeople() {
        assertArrayEquals(new long[] {34, 33, 33}, split(100, 3));
        assertArrayEquals(new long[] {1, 1, 0}, split(2, 3));
    }

    @ParameterizedTest
    @CsvSource({"0, 5", "100, 7", "9223372036854775807, 10"})
    void totalNeverChanges(long cents, int people) {
        assertEquals(cents, Arrays.stream(split(cents, people)).sum());
    }

    @ParameterizedTest
    @ValueSource(ints = {0, -1})
    void rejectsInvalidPeople(int people) {
        assertThrows(IllegalArgumentException.class, () -> split(100, people));
    }
}`, debug: '數字突然變成負數，通常是 int 溢位；檢查相乘前是否已轉成 long。金額差一分時，找出使用 double 或捨入時機不一致的地方。', quiz: ['為什麼要驗證「總和不變」？', ['加快測試', '逐一檢查每份金額，仍可能遺漏分配後少一分的問題', '避免 null', 'JUnit 規定'], 1, '不變條件適合搭配多組資料檢查。'] }
  },
  'control-flow': {
    why: 'if 適合範圍與複合條件；switch 適合把一個值對應到多種結果。新式的箭頭 switch 不會落入下一個分支，還能直接產生值，處理 enum 或 sealed 型別時，編譯器會檢查是否漏掉情況。Java 21 起 switch 可依型別比對並附加 when 條件。\n\nfor-each 用於逐一處理，需要索引時才用一般 for，次數未知用 while。深層巢狀很難閱讀，應先以 return 或 continue 排除不合格的情況。要跳出外層迴圈可使用標籤，但拆成方法再 return 通常更清楚。&& 與 || 會短路：左邊已能決定結果時，右邊不會執行，因此可安全寫成 text != null && text.isEmpty()。',
    code: c`import java.util.List;

public class ControlFlowDemo {
    enum Level { BASIC, STANDARD, ADVANCED }

    static int hours(Level level) {
        return switch (level) {
            case BASIC -> 10;
            case STANDARD -> 20;
            case ADVANCED -> {
                int practice = 15;
                yield 20 + practice;
            }
        };
    }

    static String describe(Object value) {
        return switch (value) {
            case null -> "沒有資料";
            case Integer number when number < 0 -> "負數 " + number;
            case Integer number -> "整數 " + number;
            case String text when text.isBlank() -> "空白文字";
            case String text -> "文字，長度 " + text.length();
            default -> "其他：" + value.getClass().getSimpleName();
        };
    }

    static int firstMultiple(int[][] table, int divisor) {
        for (int[] row : table) {
            for (int value : row) {
                if (value % divisor == 0) {
                    return value;
                }
            }
        }
        return -1;
    }

    public static void main(String[] args) {
        for (Level level : Level.values()) {
            System.out.print(level + "=" + hours(level) + " ");
        }
        System.out.println();
        for (Object value : java.util.Arrays.asList(5, -3, "Java", " ", null, 2.5)) {
            System.out.println(describe(value));
        }
        System.out.println(firstMultiple(new int[][] {{1, 2}, {5, 9, 6}}, 3));

        int sum = 0;
        for (int score : List.of(80, -1, 95, 0, 70)) {
            if (score < 0) {
                continue;
            }
            if (score == 0) {
                break;
            }
            sum += score;
        }
        System.out.println(sum);

        int attempts = 0;
        do {
            attempts++;
        } while (attempts * attempts < 20);
        System.out.println(attempts);
    }
}`,
    out: 'BASIC=10 STANDARD=20 ADVANCED=35\n整數 5\n負數 -3\n文字，長度 4\n空白文字\n沒有資料\n其他：Double\n9\n175\n5',
    walk: ['hours 涵蓋所有 enum 成員，因此不需要 default；新增成員時會編譯失敗，提醒補上。', '分支內需要多行時，以 yield 傳回結果。', 'when 條件較嚴格的分支要寫在前面。', '沒有 case null 時，switch 遇到 null 會拋出 NullPointerException。', '找到後以 return 直接離開兩層迴圈。'],
    traps: [['舊式 case 1: 忘記寫 break', '會繼續執行下一個分支。改用箭頭寫法。'], ['if (done = true)', '這是指定而不是比較，永遠成立。直接寫 if (done)。']],
    task: ['寫方法 static int shippingFee(int total, String region)：total 達 1000 免運為 0；否則 "island" 為 200、"main" 為 80，其他拋出 IllegalArgumentException。', c`static int shippingFee(int total, String region) {
    if (total >= 1000) {
        return 0;
    }
    return switch (region) {
        case "island" -> 200;
        case "main" -> 80;
        default -> throw new IllegalArgumentException("unknown region: " + region);
    };
}`, ['total >= 1000', 'return switch (region)', 'case "island" -> 200;', 'case "main" -> 80;', 'default -> throw new IllegalArgumentException('], '先處理免運，再以 switch 產生值。'],
    quiz: ['對 enum 使用 switch 運算式並涵蓋所有成員，不寫 default 有什麼好處？', ['執行較快', '新增成員時編譯器會指出遺漏的地方', '可以處理 null', '節省記憶體'], 1, '寫了 default，遺漏就會被默默吞掉。'],
    test: { cases: ['每個分數範圍應得到正確等第。', '各等第的邊界：59、60、79、80、100。', '小於 0 或大於 100 應拋出例外。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class GradeTest {
    static char grade(int score) {
        if (score < 0 || score > 100) {
            throw new IllegalArgumentException("invalid score: " + score);
        }
        return score >= 80 ? 'A' : score >= 60 ? 'B' : 'F';
    }

    @ParameterizedTest
    @CsvSource({"0, F", "59, F", "60, B", "79, B", "80, A", "100, A"})
    void usesInclusiveLowerBounds(int score, char expected) {
        assertEquals(expected, grade(score));
    }

    @ParameterizedTest
    @ValueSource(ints = {-1, 101})
    void rejectsOutOfRange(int score) {
        var error = assertThrows(IllegalArgumentException.class, () -> grade(score));
        assertEquals("invalid score: " + score, error.getMessage());
    }
}`, debug: '走錯分支時，在 IDE 的條件式設定中斷點，查看實際的值，並檢查條件順序與 >、>=。無窮迴圈則可用 jstack 查看程式停在哪一行。', quiz: ['最能找出 > 與 >= 寫錯的測試資料是什麼？', ['50 與 90', '60 與 80 這類分界值', '隨機數', '最大整數'], 1, '錯誤只會在分界點出現。'] }
  },
  methods: {
    why: '方法把一件事命名並重複使用。簽名就是契約：參數型別說明需要什麼，回傳型別說明會得到什麼；不合理的輸入應立即拋出例外，而不是回傳看似正常的 -1 或 null。一個方法只做一件事，計算與輸出分開，計算部分才容易測試。\n\nJava 永遠以值傳遞：傳入物件時複製的是參考，因此方法內可修改物件內容，但重新指定參數不會影響呼叫端。多載（overload）是同名但參數不同的方法，編譯時依型別選擇。可變參數 int... 在方法中就是陣列。區域變數的有效範圍越小越好，不會改變的可加上 final。工具性質、不依賴物件狀態的方法宣告為 static。',
    code: c`import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

public class MethodsDemo {
    static double average(int... scores) {
        if (scores.length == 0) {
            throw new IllegalArgumentException("scores must not be empty");
        }
        long sum = 0;
        for (int score : scores) {
            sum += score;
        }
        return (double) sum / scores.length;
    }

    static String label(String title) {
        return label(title, "未分類");
    }

    static String label(String title, String category) {
        Objects.requireNonNull(title, "title");
        return "[" + category + "] " + title.strip();
    }

    static void change(List<String> names, int count) {
        names.add("Bo");
        count = 99;
        names = new ArrayList<>();
        names.add("看不到");
    }

    /** 回傳新清單，不修改傳入的資料。 */
    static List<Integer> passed(List<Integer> scores) {
        List<Integer> result = new ArrayList<>();
        for (int score : scores) {
            if (score >= 60) {
                result.add(score);
            }
        }
        return result;
    }

    static long factorial(int n) {
        return n <= 1 ? 1 : Math.multiplyExact(n, factorial(n - 1));
    }

    public static void main(String[] args) {
        System.out.println(average(80, 91) + " " + average(new int[] {70}));
        System.out.println(label(" Java ") + " " + label("Kotlin", "JVM"));

        List<String> names = new ArrayList<>(List.of("Ada"));
        int count = 1;
        change(names, count);
        System.out.println(names + " " + count);

        System.out.println(passed(List.of(59, 60, 88)));
        System.out.println(factorial(20));
        try {
            factorial(21);
        } catch (ArithmeticException error) {
            System.out.println("21! 超出 long：" + error.getMessage());
        }
        try {
            label(null);
        } catch (NullPointerException error) {
            System.out.println("缺少 " + error.getMessage());
        }
    }
}`,
    out: '85.5 70.0\n[未分類] Java [JVM] Kotlin\n[Ada, Bo] 1\n[60, 88]\n2432902008176640000\n21! 超出 long：long overflow\n缺少 title',
    walk: ['int... 可傳入多個值，也可直接傳入陣列。', '一個參數的 label 呼叫兩個參數的版本，預設值只寫在一處。', 'change 加入的 Bo 看得到；重新指定 names 與 count 則不影響呼叫端。', '遞迴必須有結束條件；深度太大會造成 StackOverflowError。', 'requireNonNull 在入口就指出是哪個參數有問題。'],
    traps: [['方法計算後直接 println', '無法測試與重用。回傳結果，由呼叫端決定如何顯示。'], ['參數為 (boolean, boolean, boolean)', '呼叫 run(true, false, true) 看不出意思。改用 enum 或參數物件。']],
    task: ['寫方法 static int clamp(int value, int min, int max)：min 大於 max 時拋出 IllegalArgumentException，否則將 value 限制在範圍內（使用 Math.max 與 Math.min）。', c`static int clamp(int value, int min, int max) {
    if (min > max) {
        throw new IllegalArgumentException("min must not exceed max");
    }
    return Math.max(min, Math.min(value, max));
}`, ['min > max', 'throw new IllegalArgumentException(', 'Math.max(min, Math.min(value, max))'], '先以 max 限制上限，再以 min 限制下限。'],
    quiz: ['方法內執行 list = new ArrayList<>()，呼叫端的 list 會如何？', ['變成空清單', '不受影響，因為只改變了複製的參考', '變成 null', '編譯失敗'], 1, 'Java 傳遞的是參考的副本。'],
    test: { cases: ['一般頁數應算出正確的起始位置。', '第一頁、最大筆數與非常大的頁數。', '頁碼或筆數不合法時應拋出例外。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class PagingTest {
    static long offset(int page, int size) {
        if (page < 1 || size < 1 || size > 100) {
            throw new IllegalArgumentException("page=%d size=%d".formatted(page, size));
        }
        return (page - 1L) * size;
    }

    @ParameterizedTest
    @CsvSource({"1, 20, 0", "3, 20, 40", "2, 100, 100", "2147483647, 100, 214748364600"})
    void calculatesOffset(int page, int size, long expected) {
        assertEquals(expected, offset(page, size));
    }

    @ParameterizedTest
    @CsvSource({"0, 20", "-1, 20", "1, 0", "1, 101"})
    void rejectsInvalidArguments(int page, int size) {
        var error = assertThrows(IllegalArgumentException.class, () -> offset(page, size));
        assertEquals("page=" + page + " size=" + size, error.getMessage());
    }
}`, debug: '結果不正確時，以固定參數直接呼叫該方法，縮小範圍。呼叫到非預期的多載版本時，在 IDE 按住 Ctrl 點選方法名稱，確認實際連到哪一個。', quiz: ['測試頁碼 2147483647 是為了什麼？', ['真的有這麼多頁', '確認計算以 long 進行，不會溢位', '測試排序', '檢查記憶體'], 1, '若以 int 相乘，會得到錯誤甚至負數的位置。'] }
  },
  'strings-arrays': {
    why: 'String 不可變：toUpperCase、replace 都回傳新字串，原字串不變，因此可安全共用。比較內容使用 equals；== 只比較是否為同一個物件。在迴圈中以 + 串接會反覆建立新字串，大量組合時使用 StringBuilder 或 String.join。文字區塊（三個雙引號）適合撰寫 JSON 與 SQL。\n\nlength() 計算的是 UTF-16 單位，不是字數：表情符號佔 2 個單位，需要字元數時用 codePointCount。陣列長度固定，索引由 0 到 length - 1，超出就拋出 ArrayIndexOutOfBoundsException；陣列的 equals 與 toString 不看內容，要用 Arrays 類別的方法。需要增減元素時使用 List。外部傳入的陣列要複製後再保存，否則他人可從外面修改。',
    code: c`import java.util.Arrays;
import java.util.Locale;

public class StringsDemo {
    public static void main(String[] args) {
        String title = "  Java 入門  ";
        System.out.println("[" + title.strip() + "] " + title.strip().toUpperCase(Locale.ROOT) + " " + title.length());

        String first = "java";
        String second = new String("java");
        System.out.println((first == second) + " " + first.equals(second) + " " + first.equalsIgnoreCase("JAVA"));

        String mixed = "課程😀";
        System.out.println(mixed.length() + " " + mixed.codePointCount(0, mixed.length()) + " " + new StringBuilder(mixed).reverse());

        System.out.println(Arrays.toString("a,b,,".split(",")) + " " + Arrays.toString("a,b,,".split(",", -1)));
        System.out.println(String.join(" / ", "Java", "Kotlin") + " " + "-".repeat(5) + " " + "%05.1f|%-6s|%,d".formatted(3.14159, "ab", 1234567));

        String json = """
            {
              "title": "%s",
              "tags": ["jvm"]
            }""".formatted("Java");
        System.out.println(json);

        int[] scores = {88, 59, 73};
        int[] copy = scores.clone();
        Arrays.sort(copy);
        System.out.println(Arrays.toString(scores) + " " + Arrays.toString(copy) + " " + scores.equals(copy) + " " + Arrays.equals(scores, new int[] {88, 59, 73}));
        int[][] table = new int[2][3];
        table[1][2] = 7;
        System.out.println(Arrays.deepToString(table));
        try {
            System.out.println(scores[3]);
        } catch (ArrayIndexOutOfBoundsException error) {
            System.out.println(error.getMessage());
        }

        StringBuilder builder = new StringBuilder();
        for (int index = 0; index < scores.length; index++) {
            if (index > 0) {
                builder.append(", ");
            }
            builder.append(index).append('=').append(scores[index]);
        }
        System.out.println(builder);
    }
}`,
    out: '[Java 入門] JAVA 入門 11\nfalse true true\n4 3 😀程課\n[a, b] [a, b, , ]\nJava / Kotlin ----- 003.1|ab    |1,234,567\n{\n  "title": "Java",\n  "tags": ["jvm"]\n}\n[88, 59, 73] [59, 73, 88] false true\n[[0, 0, 0], [0, 0, 7]]\nIndex 3 out of bounds for length 3\n0=88, 1=59, 2=73',
    walk: ['strip 會移除包含全形空白在內的 Unicode 空白。', 'split 預設捨棄結尾的空項目；解析固定欄位時要傳入 -1。', '轉換大小寫指定 Locale.ROOT，避免土耳其語系把 i 轉成不同字元。', 'clone 複製後再排序，原陣列順序不變。', '文字區塊的縮排以最左側的內容或結尾引號為準。'],
    traps: [['name == "admin"', '有時成立、有時不成立。使用 "admin".equals(name)，也能處理 null。'], ['以 split("|") 分割', '參數是正規表示式，| 有特殊意義。使用 split("\\\\|") 或 Pattern.quote。']],
    task: ['寫方法 static String mask(String name)：保留第一個字，其餘每個字換成 *；空字串回傳空字串（假設沒有表情符號）。', c`static String mask(String name) {
    if (name.isEmpty()) {
        return "";
    }
    return name.charAt(0) + "*".repeat(name.length() - 1);
}`, ['name.isEmpty()', 'name.charAt(0)', '"*".repeat(name.length() - 1)'], '先處理空字串，避免 charAt(0) 出錯。'],
    quiz: ['"課程😀".length() 為什麼是 4？', ['中文佔兩個單位', 'length 計算 UTF-16 單位，表情符號佔 2 個', '包含結尾符號', '編碼錯誤'], 1, '要計算字元，使用 codePointCount。'],
    test: { cases: ['一般標題應轉成小寫並以連字號分隔。', '前後空白、連續符號與中文。', '全是符號或 null 時應拋出例外。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.Locale;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

class SlugTest {
    static String slug(String title) {
        String slug = title == null ? "" : title.toLowerCase(Locale.ROOT)
            .replaceAll("[^\\p{L}\\p{N}]+", "-")
            .replaceAll("^-|-$", "");
        if (slug.isEmpty()) {
            throw new IllegalArgumentException("title has no usable characters");
        }
        return slug;
    }

    @ParameterizedTest
    @CsvSource({"Hello Java, hello-java", "'  A  &  B! ', a-b", "Java 入門 1, java-入門-1", "x, x"})
    void createsReadableSlug(String title, String expected) {
        assertEquals(expected, slug(title));
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"", "   ", "!!!"})
    void rejectsTitleWithoutText(String title) {
        assertThrows(IllegalArgumentException.class, () -> slug(title));
    }
}`, debug: '兩段文字看似相同卻不相等時，逐字印出 codePoints()，常見原因是全形空白、不可見字元或組合字。陣列印出 [I@1b6d 之類的內容，改用 Arrays.toString。', quiz: ['為什麼要包含「!!!」這個案例？', ['測試速度', '移除符號後變成空字串，容易被忽略', '它是中文', '測試陣列'], 1, '處理後的結果也需要檢查是否合格。'] }
  },
  exceptions: {
    why: '例外讓錯誤無法被默默忽略，並附上發生位置。Java 分為兩類：受檢例外（IOException、SQLException）代表呼叫端可能需要處理的外部問題，編譯器強制處理或宣告；非受檢例外（RuntimeException 的子類別）多半代表程式或輸入錯誤。\n\n捕捉的原則是：只在能實際處理的地方捕捉，並使用最具體的型別。重新包裝時要保留原因（cause），否則會失去真正的錯誤來源。空的 catch 是最難追查的問題。檔案、連線等資源一律使用 try-with-resources，無論成功或失敗都會依相反順序關閉。不要用例外控制一般流程；查無資料這類正常情況，可用 Optional 表示。',
    code: c`import java.io.IOException;
import java.util.Map;

public class ExceptionsDemo {
    static final class CourseNotFoundException extends RuntimeException {
        private static final long serialVersionUID = 1L;
        private final int id;

        CourseNotFoundException(int id) {
            super("找不到課程 " + id);
            this.id = id;
        }

        int id() {
            return id;
        }
    }

    static final class StorageException extends RuntimeException {
        private static final long serialVersionUID = 1L;

        StorageException(String message, Throwable cause) {
            super(message, cause);
        }
    }

    record Connection(String name) implements AutoCloseable {
        Connection {
            System.out.print("[開啟 " + name + "]");
        }

        String query(int id) throws IOException {
            if (id == 13) {
                throw new IOException("連線中斷");
            }
            return Map.of(1, "Java", 2, "Kotlin").get(id);
        }

        @Override
        public void close() {
            System.out.print("[關閉 " + name + "]");
        }
    }

    static String find(int id) {
        try (var pool = new Connection("pool"); var connection = new Connection("db")) {
            String title = connection.query(id);
            if (title == null) {
                throw new CourseNotFoundException(id);
            }
            return title;
        } catch (IOException error) {
            throw new StorageException("無法讀取課程 " + id, error);
        }
    }

    public static void main(String[] args) {
        for (int id : new int[] {1, 9, 13}) {
            try {
                System.out.println(" 200 " + find(id));
            } catch (CourseNotFoundException error) {
                System.out.println(" 404 " + error.getMessage() + "，編號 " + error.id());
            } catch (StorageException error) {
                System.out.println(" 500 " + error.getMessage() + "，原因：" + error.getCause().getMessage());
            }
        }
        try {
            Integer.parseInt("12a");
        } catch (NumberFormatException error) {
            System.out.println(error.getMessage());
        } finally {
            System.out.println("無論如何都會執行");
        }
    }
}`,
    out: '[開啟 pool][開啟 db][關閉 db][關閉 pool] 200 Java\n[開啟 pool][開啟 db][關閉 db][關閉 pool] 404 找不到課程 9，編號 9\n[開啟 pool][開啟 db][關閉 db][關閉 pool] 500 無法讀取課程 13，原因：連線中斷\nFor input string: "12a"\n無論如何都會執行',
    walk: ['兩個資源以相反順序關閉：先 db 再 pool，發生例外時也一樣。', 'CourseNotFoundException 帶有 id，呼叫端不必解析文字。', 'IOException 轉成領域層的 StorageException，並以 cause 保留原因。', '資源關閉後才執行 catch。', '實作 AutoCloseable 的類別都能放進 try 的括號。'],
    traps: [['catch (Exception e) {}', '錯誤完全消失。處理、記錄或重新拋出，三者擇一。'], ['在 finally 中寫 return', '會蓋掉原本的例外。finally 只做清理。']],
    task: ['寫方法 static int parsePort(String text)：以 Integer.parseInt 解析，格式錯誤時拋出 IllegalArgumentException 並保留原因；不在 1 到 65535 之間也拋出。', c`static int parsePort(String text) {
    int port;
    try {
        port = Integer.parseInt(text);
    } catch (NumberFormatException error) {
        throw new IllegalArgumentException("port must be a number", error);
    }
    if (port < 1 || port > 65535) {
        throw new IllegalArgumentException("port out of range: " + port);
    }
    return port;
}`, ['Integer.parseInt(text)', 'catch (NumberFormatException error)', 'number", error)', 'port < 1 || port > 65535'], '第二個建構子參數就是原因。'],
    quiz: ['重新包裝例外時為什麼要傳入原例外？', ['減少記憶體', '保留真正的錯誤來源，紀錄中會顯示 Caused by', '語法規定', '避免編譯警告'], 1, '沒有 cause 就只看得到包裝後的訊息。'],
    test: { cases: ['成功時回傳結果並關閉資源。', '工作與關閉都失敗時，關閉的錯誤應列為 suppressed。', '失敗時資源仍須關閉，且保留原始錯誤。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.function.Supplier;
import org.junit.jupiter.api.Test;

class ResourceTest {
    static final class Resource implements AutoCloseable {
        boolean closed;
        RuntimeException closeError;

        @Override
        public void close() {
            closed = true;
            if (closeError != null) {
                throw closeError;
            }
        }
    }

    static <T> T use(Resource resource, Supplier<T> work) {
        try (resource) {
            return work.get();
        }
    }

    private final Resource resource = new Resource();

    @Test
    void closesAfterSuccess() {
        assertEquals("ok", use(resource, () -> "ok"));
        assertTrue(resource.closed);
    }

    @Test
    void closesAfterFailure() {
        var original = new IllegalStateException("work failed");
        var error = assertThrows(IllegalStateException.class, () -> use(resource, () -> {
            throw original;
        }));
        assertSame(original, error);
        assertTrue(resource.closed);
    }

    @Test
    void keepsBothErrors() {
        resource.closeError = new IllegalStateException("close failed");
        var error = assertThrows(IllegalArgumentException.class, () -> use(resource, () -> {
            throw new IllegalArgumentException("work failed");
        }));
        assertSame(resource.closeError, error.getSuppressed()[0]);
    }
}`, debug: '由堆疊紀錄最下方的 Caused by 開始看，再找第一行屬於自己程式的位置。只看到包裝後的訊息，代表某處沒有傳入 cause。', quiz: ['工作與關閉都失敗時，try-with-resources 會拋出哪一個？', ['關閉的錯誤', '工作的錯誤，關閉的錯誤附在 suppressed', '兩個都不拋出', '隨機一個'], 1, '主要原因不會被清理時的錯誤蓋掉。'] }
  },
  'classes-objects': {
    why: '類別把資料與處理資料的規則放在一起。欄位設為 private，外界只能透過方法改變，物件才能隨時保持合理狀態，例如名額不會變成負數。建構子負責檢查必要資料，不允許產生半成品；不會改變的欄位宣告為 final。\n\n方法名稱應表達意圖，寫 course.enroll(student)，而不是提供 setStudents 讓外界自行修改。回傳集合時給予不可修改的副本。static 欄位屬於類別而非物件，全程式共用，可變的 static 會讓測試互相影響，應避免。== 比較是否為同一個物件；需要以內容判斷時覆寫 equals，並且必須一起覆寫 hashCode，否則放進 HashSet 會找不到。覆寫 toString 有助於除錯。',
    code: c`import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

public class ClassesDemo {
    static final class Course {
        private final String code;
        private final int capacity;
        private final Set<String> students = new LinkedHashSet<>();
        private String title;

        Course(String code, String title, int capacity) {
            if (capacity <= 0) {
                throw new IllegalArgumentException("名額須大於 0");
            }
            this.code = Objects.requireNonNull(code, "code");
            this.capacity = capacity;
            rename(title);
        }

        void rename(String title) {
            if (title == null || title.isBlank()) {
                throw new IllegalArgumentException("標題不可空白");
            }
            this.title = title.strip();
        }

        boolean enroll(String student) {
            if (students.size() >= capacity && !students.contains(student)) {
                throw new IllegalStateException("課程已額滿");
            }
            return students.add(student);
        }

        int remaining() {
            return capacity - students.size();
        }

        List<String> students() {
            return List.copyOf(students);
        }

        @Override
        public boolean equals(Object other) {
            return other instanceof Course course && code.equals(course.code);
        }

        @Override
        public int hashCode() {
            return code.hashCode();
        }

        @Override
        public String toString() {
            return "Course[" + code + ", " + title + ", 剩餘 " + remaining() + "]";
        }
    }

    public static void main(String[] args) {
        Course java = new Course("J01", " Java ", 2);
        System.out.println(java.enroll("Ada") + " " + java.enroll("Ada") + " " + java.enroll("Bo"));
        System.out.println(java);

        List<Runnable> invalid = List.of(
            () -> java.enroll("Cat"),
            () -> java.rename(" "),
            () -> java.students().add("Dan"),
            () -> new Course("X", "X", 0));
        for (Runnable action : invalid) {
            try {
                action.run();
            } catch (RuntimeException error) {
                System.out.println(error.getClass().getSimpleName() + "：" + error.getMessage());
            }
        }

        Course sameCode = new Course("J01", "另一個名稱", 5);
        System.out.println((java == sameCode) + " " + java.equals(sameCode) + " " + new HashSet<>(List.of(java)).contains(sameCode));
    }
}`,
    out: 'true false true\nCourse[J01, Java, 剩餘 0]\nIllegalStateException：課程已額滿\nIllegalArgumentException：標題不可空白\nUnsupportedOperationException：null\nIllegalArgumentException：名額須大於 0\nfalse true true',
    walk: ['建構子呼叫 rename，標題的檢查只寫一次；Course 為 final，不會被子類別改寫。', '重複報名回傳 false，不會占用名額。', 'List.copyOf 回傳不可修改的副本，外界無法繞過 enroll。', '課程以代碼識別，因此 equals 與 hashCode 都只使用 code。', 'instanceof Course course 同時檢查型別並宣告變數，null 會得到 false。'],
    traps: [['為每個欄位自動產生 getter 與 setter', '規則散落各處。只公開真正需要的行為。'], ['覆寫 equals 但沒有覆寫 hashCode', 'HashSet 與 HashMap 會失效。兩者使用相同欄位一起覆寫。']],
    task: ['寫 final class Counter：private int 欄位 value；方法 increment() 加 1，value() 回傳目前值。', c`final class Counter {
    private int value;

    void increment() {
        value++;
    }

    int value() {
        return value;
    }
}`, ['final class Counter', 'private int value;', 'void increment()', 'value++;', 'return value;'], 'int 欄位的預設值為 0。'],
    quiz: ['為什麼 students() 回傳 List.copyOf(students)？', ['排序', '避免外界直接修改內部資料、繞過名額檢查', '加快查詢', '節省記憶體'], 1, '物件的規則只有在內部資料受保護時才有效。'],
    test: { cases: ['存款與提款後餘額應正確。', '剛好提光全部餘額。', '金額不合法或餘額不足時應拋出例外，且餘額不變。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class AccountTest {
    static final class Account {
        private long balance;

        void deposit(long cents) {
            requirePositive(cents);
            balance = Math.addExact(balance, cents);
        }

        void withdraw(long cents) {
            requirePositive(cents);
            if (cents > balance) {
                throw new IllegalStateException("insufficient balance");
            }
            balance -= cents;
        }

        long balance() {
            return balance;
        }

        private static void requirePositive(long cents) {
            if (cents <= 0) {
                throw new IllegalArgumentException("amount must be positive");
            }
        }
    }

    private Account account;

    @BeforeEach
    void createAccount() {
        account = new Account();
        account.deposit(100);
    }

    @Test
    void canWithdrawEverything() {
        account.withdraw(100);
        assertEquals(0, account.balance());
    }

    @Test
    void overdraftChangesNothing() {
        assertThrows(IllegalStateException.class, () -> account.withdraw(101));
        assertEquals(100, account.balance());
    }

    @ParameterizedTest
    @ValueSource(longs = {0, -1})
    void rejectsInvalidAmount(long cents) {
        assertThrows(IllegalArgumentException.class, () -> account.deposit(cents));
        assertThrows(IllegalArgumentException.class, () -> account.withdraw(cents));
        assertEquals(100, account.balance());
    }

    @Test
    void overflowChangesNothing() {
        assertThrows(ArithmeticException.class, () -> account.deposit(Long.MAX_VALUE));
        assertEquals(100, account.balance());
    }
}`, debug: '狀態被意外改變時，在欄位設定「修改時中斷」的中斷點，查看是誰改的。HashSet 找不到物件，檢查 equals、hashCode，以及加入後是否改變了參與計算的欄位。', quiz: ['@BeforeEach 為什麼每次都建立新的帳戶？', ['JUnit 限制', '避免測試之間共用狀態而互相影響', '增加速度', '產生假資料'], 1, '每個測試都應能單獨執行。'] }
  },
  'encapsulation-records': {
    why: 'record 用一行宣告不可變的資料：自動產生建構子、讀取方法、equals、hashCode 與 toString，適合 DTO、設定、查詢結果與值物件。緊湊建構子可檢查並整理輸入，因此只要物件存在，內容就是合法的。\n\n值物件以內容判斷相等，例如 Money 或 Email，沒有身分概念；而學生、訂單這類實體以編號識別，狀態會改變，適合用一般類別。以值物件取代單純的 String 與 long，可避免把金額與數量傳反，也讓驗證只寫一次。record 只保證欄位不能重新指定，欄位若是 List，仍須以 List.copyOf 保護內容。要「修改」時建立新的物件。record 也支援解構比對。',
    code: c`import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class RecordsDemo {
    record Money(long cents, String currency) {
        Money {
            if (cents < 0 || !currency.matches("[A-Z]{3}")) {
                throw new IllegalArgumentException("金額或幣別不正確");
            }
        }

        static Money twd(long dollars) {
            return new Money(Math.multiplyExact(dollars, 100L), "TWD");
        }

        Money plus(Money other) {
            if (!currency.equals(other.currency)) {
                throw new IllegalArgumentException("幣別不同：" + currency + " 與 " + other.currency);
            }
            return new Money(Math.addExact(cents, other.cents), currency);
        }
    }

    record Email(String value) {
        Email {
            value = value.strip().toLowerCase(Locale.ROOT);
            if (!value.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")) {
                throw new IllegalArgumentException("信箱格式不正確");
            }
        }
    }

    record Order(String id, Email buyer, List<Money> items) {
        Order {
            items = List.copyOf(items);
        }

        Money total() {
            return items.stream().reduce(new Money(0, "TWD"), Money::plus);
        }

        Order withItem(Money item) {
            var next = new ArrayList<>(items);
            next.add(item);
            return new Order(id, buyer, next);
        }
    }

    public static void main(String[] args) {
        var source = new ArrayList<>(List.of(Money.twd(900)));
        Order order = new Order("A1", new Email(" Ada@Example.com "), source);
        source.clear();
        Order bigger = order.withItem(Money.twd(100));
        System.out.println(order.items().size() + " " + bigger.total());
        System.out.println(order.buyer() + " " + new Email("ada@example.com").equals(order.buyer()));

        Object value = bigger;
        if (value instanceof Order(String id, Email(String address), var items) && !items.isEmpty()) {
            System.out.println(id + " " + address + " " + items.size());
        }

        List<Runnable> invalid = List.of(
            () -> new Email("ada"), () -> Money.twd(1).plus(new Money(1, "USD")), () -> order.items().clear());
        for (Runnable action : invalid) {
            try {
                action.run();
            } catch (RuntimeException error) {
                System.out.println(error.getClass().getSimpleName() + " " + error.getMessage());
            }
        }
    }
}`,
    out: '1 Money[cents=100000, currency=TWD]\nEmail[value=ada@example.com] true\nA1 ada@example.com 2\nIllegalArgumentException 信箱格式不正確\nIllegalArgumentException 幣別不同：TWD 與 USD\nUnsupportedOperationException null',
    walk: ['緊湊建構子中重新指定參數，就會以整理後的值存入欄位。', 'List.copyOf 使來源清空後，訂單仍保留原內容。', 'withItem 回傳新訂單，原訂單不變。', 'instanceof 可直接拆解巢狀 record，取出需要的欄位。', '工廠方法 Money.twd 讓呼叫端不必換算單位。'],
    traps: [['record Report(int[] data)', '陣列內容可被修改，equals 也不比較內容。改用不可變的 List。'], ['把需要逐步改變狀態的實體寫成 record', '到處產生新物件且難以追蹤。使用一般類別。']],
    task: ['寫 record Percentage(int value)：緊湊建構子檢查 0 到 100，否則拋出 IllegalArgumentException；方法 String text() 回傳例如 "85%"。', c`record Percentage(int value) {
    Percentage {
        if (value < 0 || value > 100) {
            throw new IllegalArgumentException("value must be 0 to 100");
        }
    }

    String text() {
        return value + "%";
    }
}`, ['record Percentage(int value)', 'value < 0 || value > 100', 'throw new IllegalArgumentException(', 'return value + "%";'], '緊湊建構子只寫名稱，不寫參數括號。'],
    quiz: ['record 的欄位是 List 時，還需要做什麼才能真正不可變？', ['什麼都不用', '在建構子以 List.copyOf 複製', '加上 static', '改成 public'], 1, '欄位不能重新指定，但清單內容仍可能被外部修改。'],
    test: { cases: ['內容相同的物件應相等，並可作為 Map 的鍵。', '開始等於結束的單日範圍；相鄰但不重疊的範圍。', '結束早於開始時應拋出例外。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class DateRangeTest {
    record DateRange(LocalDate start, LocalDate end) {
        DateRange {
            if (end.isBefore(start)) {
                throw new IllegalArgumentException("end is before start");
            }
        }

        long days() {
            return ChronoUnit.DAYS.between(start, end) + 1;
        }

        boolean overlaps(DateRange other) {
            return !end.isBefore(other.start) && !other.end.isBefore(start);
        }
    }

    private static DateRange range(int from, int to) {
        return new DateRange(LocalDate.of(2026, 9, from), LocalDate.of(2026, 9, to));
    }

    @Test
    void equalValuesAreInterchangeable() {
        assertEquals("春季", Map.of(range(1, 5), "春季").get(range(1, 5)));
        assertEquals(1, range(3, 3).days());
        assertEquals(5, range(1, 5).days());
    }

    @ParameterizedTest
    @CsvSource({"1, 5, 5, 9, true", "1, 5, 6, 9, false", "1, 9, 3, 4, true", "6, 9, 1, 5, false"})
    void detectsOverlap(int a, int b, int c, int d, boolean expected) {
        assertEquals(expected, range(a, b).overlaps(range(c, d)));
        assertEquals(expected, range(c, d).overlaps(range(a, b)));
    }

    @Test
    void rejectsReversedRange() {
        assertThrows(IllegalArgumentException.class, () -> range(5, 4));
    }
}`, debug: 'record 會自動產生 toString，可直接印出查看所有欄位。看似相同卻不相等時，逐欄比較型別，例如 BigDecimal 的 1.0 與 1.00。', quiz: ['為什麼 overlaps 要以相反順序再測一次？', ['增加數量', '重疊關係應對稱，寫錯其中一個條件時只有單向會錯', 'JUnit 規定', '測試效能'], 1, '對稱性是這個方法應有的性質。'] }
  },
  'interfaces-inheritance': {
    why: '介面描述「能做什麼」，類別可實作多個介面。呼叫端依賴介面，就能替換實作或在測試中使用替身。繼承則表示「是一種」，子類別會依賴父類別的內部細節，父類別改動可能意外破壞子類別，因此只在關係真正成立、且父類別為此設計時才使用。\n\n多數情況應以組合取代繼承：把需要的功能當成欄位持有，再委派給它，例如用包裝類別為任何通知方式加上重試。介面的 default 方法可提供共用行為。sealed 介面限定有哪些實作，搭配 switch 就能由編譯器檢查是否處理完整。沒有打算被繼承的類別宣告為 final。覆寫方法必須加上 @Override，名稱或參數寫錯時才會立即發現。',
    code: c`import java.util.ArrayList;
import java.util.List;

public class ContractsDemo {
    interface Notifier {
        boolean send(String user, String message);

        default int sendAll(List<String> users, String message) {
            int sent = 0;
            for (String user : users) {
                sent += send(user, message) ? 1 : 0;
            }
            return sent;
        }
    }

    record ConsoleNotifier(String prefix) implements Notifier {
        @Override
        public boolean send(String user, String message) {
            System.out.println(prefix + user + "：" + message);
            return true;
        }
    }

    static final class FlakyNotifier implements Notifier {
        private int calls;

        @Override
        public boolean send(String user, String message) {
            return ++calls % 3 == 0;
        }
    }

    /** 以組合為任何 Notifier 加上重試。 */
    record Retrying(Notifier inner, int attempts) implements Notifier {
        @Override
        public boolean send(String user, String message) {
            for (int attempt = 1; attempt <= attempts; attempt++) {
                if (inner.send(user, message)) {
                    return true;
                }
            }
            return false;
        }
    }

    sealed interface Shape permits Circle, Rectangle {}
    record Circle(double radius) implements Shape {}
    record Rectangle(double width, double height) implements Shape {}

    static double area(Shape shape) {
        return switch (shape) {
            case Circle(double radius) -> Math.PI * radius * radius;
            case Rectangle(double width, double height) -> width * height;
        };
    }

    abstract static class Report {
        final String render() {
            return "== " + title() + " ==\n" + String.join("\n", lines());
        }

        protected abstract String title();

        protected abstract List<String> lines();
    }

    static final class ScoreReport extends Report {
        @Override
        protected String title() {
            return "成績";
        }

        @Override
        protected List<String> lines() {
            return List.of("Ada 92", "Bo 58");
        }
    }

    public static void main(String[] args) {
        System.out.println(new ConsoleNotifier("→ ").sendAll(List.of("Ada", "Bo"), "上課了"));
        List<Boolean> results = new ArrayList<>();
        for (int attempts : new int[] {1, 3}) {
            results.add(new Retrying(new FlakyNotifier(), attempts).send("Ada", "hi"));
        }
        System.out.println(results);
        System.out.printf("%.2f %.1f%n", area(new Circle(1)), area(new Rectangle(2, 3.5)));
        System.out.println(new ScoreReport().render());
    }
}`,
    out: '→ Ada：上課了\n→ Bo：上課了\n2\n[false, true]\n3.14 7.0\n== 成績 ==\nAda 92\nBo 58',
    walk: ['Retrying 不需要知道通知如何送出，可包裝任何實作，也能層層組合。', 'sendAll 是 default 方法，所有實作自動擁有。', 'Shape 是 sealed，area 的 switch 不需要 default；新增圖形時會提醒補上。', 'Report 固定輸出流程，子類別只填入內容，render 為 final 不可改寫。', '這種父類別專為繼承設計，並明確標示哪些方法需要實作。'],
    traps: [['為了重用幾個方法就 extends 工具類別', '取得一堆不相關的公開方法。改用組合或靜態方法。'], ['在建構子中呼叫可被覆寫的方法', '子類別欄位尚未初始化就被使用。建構子只呼叫 private 或 final 方法。']],
    task: ['寫 final class RecordingNotifier implements Notifier：把訊息加入 List<String> messages 欄位，send 回傳 true，供測試使用。', c`final class RecordingNotifier implements Notifier {
    final List<String> messages = new ArrayList<>();

    @Override
    public boolean send(String user, String message) {
        messages.add(user + ": " + message);
        return true;
    }
}`, ['implements Notifier', 'new ArrayList<>()', '@Override', 'messages.add(', 'return true;'], '介面方法的實作必須是 public。'],
    taskPre: 'interface Notifier { boolean send(String user, String message); }',
    quiz: ['想為現有的多種通知方式都加上重試，哪一種做法較好？', ['每個類別都繼承 RetryBase', '建立包裝任何 Notifier 的類別，以組合加入重試', '複製重試程式', '使用全域變數'], 1, '組合不影響原有類別，也能與其他功能疊加。'],
    test: { cases: ['成功時只呼叫一次。', '最後一次才成功；次數上限為 1。', '全部失敗時回傳 false，呼叫次數不可超過上限。'], code: c`import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class RetryingTest {
    interface Sender {
        boolean send(String message);
    }

    record Retrying(Sender inner, int attempts) implements Sender {
        Retrying {
            if (attempts < 1) {
                throw new IllegalArgumentException("attempts must be positive");
            }
        }

        @Override
        public boolean send(String message) {
            for (int attempt = 1; attempt <= attempts; attempt++) {
                if (inner.send(message)) {
                    return true;
                }
            }
            return false;
        }
    }

    static final class SucceedsAt implements Sender {
        private final int successAt;
        private int calls;

        SucceedsAt(int successAt) {
            this.successAt = successAt;
        }

        @Override
        public boolean send(String message) {
            return ++calls >= successAt;
        }
    }

    @ParameterizedTest
    @CsvSource({"1, 3, true, 1", "3, 3, true, 3", "4, 3, false, 3", "1, 1, true, 1", "2, 1, false, 1"})
    void stopsAtSuccessOrLimit(int successAt, int attempts, boolean expected, int calls) {
        var sender = new SucceedsAt(successAt);
        assertEquals(expected, new Retrying(sender, attempts).send("hi"));
        assertEquals(calls, sender.calls);
    }

    @Test
    void rejectsZeroAttempts() {
        assertThrows(IllegalArgumentException.class, () -> new Retrying(new SucceedsAt(1), 0));
    }
}`, debug: '執行到非預期的實作時，印出 object.getClass()。覆寫沒有作用，檢查是否加上 @Override，以及方法是否為 static 或 private。', quiz: ['為什麼除了結果，還要檢查呼叫次數？', ['統計用途', '結果正確仍可能多送一次，例如重複寄信', '介面規定', '避免 null'], 1, '有副作用的操作，次數本身就是重要行為。'] }
  }
};
