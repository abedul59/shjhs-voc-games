import { code as c } from '../code.js';

export default {
  'kotlin-syntax': {
    why: 'Kotlin 編譯成與 Java 相同的 bytecode，但語法更精簡：不需要分號、可省略型別、沒有 new。val 只能指定一次，var 可重新指定；預設使用 val，資料流向就容易追蹤。val 只表示變數不能換成別的物件，內容仍可能改變。\n\nKotlin 的 if、when、try 都是運算式，可直接產生值，因此不需要先宣告變數再到各分支設定。字串以 $名稱 或大括號嵌入運算結果。== 比較內容（會呼叫 equals 並安全處理 null），=== 才比較是否為同一個物件，與 Java 相反。整數與 Long 之間不會自動轉換，必須呼叫 toLong()，這避免了許多隱藏錯誤。範圍寫成 1..5，不含結尾則用 0..<5。',
    code: c`fun grade(score: Int): String = when {
    score !in 0..100 -> "不合法"
    score >= 80 -> "優"
    score >= 60 -> "及格"
    else -> "需加強"
}

fun main() {
    val title = "Kotlin"
    var attempts = 0
    attempts += 1
    println("$title 有 §{title.length} 個字，嘗試 $attempts 次")

    val scores = mutableListOf(88, 59)
    scores.add(101)
    println(scores.map { grade(it) })

    val status = if (scores.size > 2) "足夠" else "太少"
    val number = try {
        "12a".toInt()
    } catch (_: NumberFormatException) {
        -1
    }
    println("$status $number §{"12a".toIntOrNull()}")

    val first = StringBuilder("java").toString()
    val second = StringBuilder("java").toString()
    println("§{first == second} §{first === second}")

    val price: Int = 2_000_000_000
    println("§{price + price} §{price.toLong() + price}")

    for (index in 0..<3) print("$index ")
    for (index in 10 downTo 1 step 4) print("$index ")
    for ((index, score) in scores.withIndex()) print("$index=$score ")
    println()

    val query = """
        |SELECT title
        |FROM courses
    """.trimMargin()
    println(query)

    outer@ for (row in 1..3) {
        for (column in 1..3) {
            if (row * column == 4) {
                println("在 $row, $column 停止")
                break@outer
            }
        }
    }
}`,
    out: 'Kotlin 有 6 個字，嘗試 1 次\n[優, 需加強, 不合法]\n足夠 -1 null\ntrue false\n-294967296 4000000000\n0 1 2 10 6 2 0=88 1=59 2=101\nSELECT title\nFROM courses\n在 2, 2 停止',
    walk: ['只有一個運算式的函式可用 = 直接寫出結果。', 'scores 是 val，仍能加入元素，因為改變的是清單內容。', 'try 的最後一行就是結果；多數解析也有 toIntOrNull 這類版本。', '兩個 Int 相加仍會溢位，必須先轉成 Long。', '以 kotlinc Main.kt -include-runtime -d app.jar 編譯，再執行 java -jar app.jar；檔案中的 main 屬於 MainKt 類別。'],
    traps: [['習慣性使用 var', '難以確認值在哪裡改變。先寫 val，需要時再改。'], ['以 === 比較字串', '比較的是物件而非內容。使用 ==。']],
    task: ['寫函式 fun shippingFee(total: Int, region: String): Int：total 達 1000 為 0，否則以 when 判斷 "island" 為 200、"main" 為 80，其他拋出 IllegalArgumentException。', c`fun shippingFee(total: Int, region: String): Int = when {
    total >= 1000 -> 0
    region == "island" -> 200
    region == "main" -> 80
    else -> throw IllegalArgumentException("unknown region: $region")
}`, ['= when {', 'total >= 1000 -> 0', 'region == "island" -> 200', 'region == "main" -> 80', 'else -> throw IllegalArgumentException('], '沒有參數的 when 可寫任意條件。'],
    quiz: ['val items = mutableListOf(1) 之後可以執行 items.add(2) 嗎？', ['不可以，val 不能改變', '可以，val 只限制不能重新指定變數', '只有在函式外可以', '會產生新的清單'], 1, '需要防止修改時，型別應宣告為 List。'],
    test: { cases: ['每個分數區間應得到正確結果。', '邊界 0、59、60、79、80、100。', '-1 與 101 應視為不合法。'], code: c`import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource
import kotlin.test.assertEquals

class GradeRuleTest {
    private fun grade(score: Int): String = when {
        score !in 0..100 -> "invalid"
        score >= 80 -> "A"
        score >= 60 -> "B"
        else -> "F"
    }

    @ParameterizedTest
    @CsvSource("0, F", "59, F", "60, B", "79, B", "80, A", "100, A")
    fun usesInclusiveLowerBounds(score: Int, expected: String) {
        assertEquals(expected, grade(score))
    }

    @ParameterizedTest
    @CsvSource("-1", "101")
    fun rejectsValuesOutsideRange(score: Int) {
        assertEquals("invalid", grade(score))
    }
}`, debug: 'when 走錯分支時，由上往下檢查條件，第一個成立的分支就會執行。型別不符的編譯錯誤，可在 IDE 顯示推斷出的型別（Ctrl+Shift+P）確認。', quiz: ['為什麼要把不合法的分數放在 when 的第一個條件？', ['執行較快', '否則 101 會先符合 >= 80 而得到 A', '語法規定', '避免 null'], 1, 'when 只執行第一個成立的分支。'] }
  },
  'kotlin-null-safety': {
    why: 'Kotlin 把「可能沒有值」寫進型別：String 絕對不是 null，String? 才可能是。編譯器會阻止直接使用可空型別，因此大多數 NullPointerException 在編譯時就被發現。以 if 檢查過後，編譯器會在該範圍內自動視為非空（smart cast）。\n\n常用工具：?. 遇到 null 就回傳 null；?: 提供替代值，也可接 return 或 throw 提早離開；let 只在有值時執行。!! 表示「我保證不是 null」，錯了就拋出例外，應盡量避免。requireNotNull 可附上清楚的訊息。需要注意的邊界是 Java：來自 Java 且沒有標註的值屬於平台型別，編譯器不會提醒，接收時要明確寫出型別。可變屬性可能被其他執行緒改變，因此先存到區域變數再檢查。',
    code: c`data class Teacher(val name: String, val email: String?)
data class Course(val title: String, val teacher: Teacher?)

class Session {
    var user: String? = null

    fun greeting(): String {
        val current = user ?: return "請先登入"
        return "歡迎，$current（§{current.length} 個字）"
    }
}

fun contact(course: Course?): String =
    course?.teacher?.email?.takeIf { "@" in it } ?: "未提供"

fun parsePort(text: String?): Int {
    val value = requireNotNull(text) { "缺少 PORT" }.trim().toIntOrNull()
        ?: throw IllegalArgumentException("PORT 必須是數字")
    require(value in 1..65535) { "PORT 超出範圍：$value" }
    return value
}

fun main() {
    val courses = listOf(
        Course("Java", Teacher("Ada", "ada@example.com")),
        Course("Kotlin", Teacher("Bo", null)),
        Course("Go", null),
        null,
    )
    println(courses.map(::contact))
    println(courses.filterNotNull().mapNotNull { it.teacher?.name })

    val session = Session()
    println(session.greeting())
    session.user = "Ada"
    println(session.greeting())
    session.user?.let { println("登入者 §{it.uppercase()}") }

    for (text in listOf("8080", null, "80a", "70000")) {
        println(runCatching { parsePort(text) }.fold({ "埠 $it" }, { it.message }))
    }

    val value: Any = "文字"
    if (value is String) println(value.length)
    println(value as? Int)

    val nickname: String? = null
    println("§{nickname.isNullOrBlank()} §{nickname.orEmpty().length} §{nickname?.length ?: 0}")
    try {
        println(nickname!!.length)
    } catch (_: NullPointerException) {
        println("!! 判斷錯誤就會失敗")
    }
    val fromJava: String? = System.getProperty("no.such.key")
    println(fromJava ?: "Java 回傳 null")
}`,
    out: '[ada@example.com, 未提供, 未提供, 未提供]\n[Ada, Bo]\n請先登入\n歡迎，Ada（3 個字）\n登入者 ADA\n埠 8080\n缺少 PORT\nPORT 必須是數字\nPORT 超出範圍：70000\n2\nnull\ntrue 0 0\n!! 判斷錯誤就會失敗\nJava 回傳 null',
    walk: ['一連串的 ?. 只要有一段為 null，就直接得到 null。', '?: return 能在開頭排除沒有值的情況，後面不需再檢查。', 'user 是可變屬性，因此先存入 current，編譯器才能確定它不是 null。', 'require 與 requireNotNull 失敗時拋出 IllegalArgumentException。', 'System.getProperty 來自 Java，明確寫成 String? 才能獲得保護。'],
    traps: [['到處使用 !! 讓程式編譯', '把編譯錯誤變成執行時錯誤。使用 ?:、?. 或提早 return。'], ['所有屬性都宣告為可空', '每次使用都要檢查。只有確實可能沒有值時才加 ?。']],
    task: ['寫函式 fun displayName(name: String?, email: String): String：name 去除空白後不為空則使用它，否則使用 email 中 @ 之前的文字。', c`fun displayName(name: String?, email: String): String =
    name?.trim()?.takeIf { it.isNotEmpty() } ?: email.substringBefore("@")`, ['name?.trim()', 'takeIf { it.isNotEmpty() }', '?: email.substringBefore("@")'], 'takeIf 條件不成立時回傳 null，正好接上 ?:。'],
    quiz: ['val size = name?.length ?: 0，當 name 為 null 時 size 是多少？', ['null', '0', '拋出例外', '-1'], 1, '?. 得到 null，接著由 ?: 提供 0。'],
    test: { cases: ['提供完整資料時應原樣使用。', 'null、空白字串與前後空白都應妥善處理。', '必填資料缺少時應拋出含欄位名稱的例外。'], code: c`import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull

class ProfileInputTest {
    data class Profile(val name: String, val phone: String?)

    private fun profileOf(input: Map<String, String?>): Profile {
        fun optional(key: String) = input[key]?.trim()?.ifEmpty { null }
        return Profile(
            name = requireNotNull(optional("name")) { "name is required" },
            phone = optional("phone"),
        )
    }

    @Test
    fun trimsValues() {
        assertEquals(Profile("Ada", "0912"), profileOf(mapOf("name" to " Ada ", "phone" to "0912")))
    }

    @Test
    fun optionalValueBecomesNull() {
        for (phone in listOf(null, "", "  ")) {
            assertNull(profileOf(mapOf("name" to "Ada", "phone" to phone)).phone)
        }
        assertNull(profileOf(mapOf("name" to "Ada")).phone)
    }

    @Test
    fun missingNameIsReported() {
        for (input in listOf(emptyMap(), mapOf("name" to null), mapOf("name" to " "))) {
            val error = assertFailsWith<IllegalArgumentException> { profileOf(input) }
            assertEquals("name is required", error.message)
        }
    }
}`, debug: '在 Kotlin 中仍出現 NullPointerException 時，先搜尋 !!，再檢查來自 Java 的回傳值，以及在 init 中使用尚未初始化的屬性。lateinit 尚未設定則會出現 UninitializedPropertyAccessException。', quiz: ['為什麼空字串也要轉成 null？', ['節省空間', '統一表示「沒有填寫」，後續只需檢查一種情況', '空字串不合法', '避免編譯錯誤'], 1, '同一件事有兩種表示方式，很容易漏掉其中一種。'] }
  },
  'kotlin-functions': {
    why: 'Kotlin 的函式可直接寫在檔案中，不必放進類別。預設參數取代大量多載，具名參數讓呼叫處一眼看出每個值的意思，特別適合多個布林或相同型別的參數。函式也是值，型別寫成 (Int) -> Boolean，能存入變數、當成參數或回傳。\n\n當最後一個參數是函式時，可把 lambda 寫在括號外，這是 Kotlin 集合與 DSL 語法的基礎；只有一個參數時可用 it。inline 函式會把 lambda 內容直接展開，沒有額外物件，並允許在 lambda 中 return 外層函式。範圍函式各有用途：apply 設定並回傳物件本身，also 附加動作，let 轉換值，run 執行並回傳結果；巢狀使用會難以閱讀，適度即可。只在一處使用的小工具可寫成區域函式。',
    code: c`data class Mail(var to: String = "", var subject: String = "", val tags: MutableList<String> = mutableListOf())

fun formatPrice(cents: Long, currency: String = "TWD", showCurrency: Boolean = true): String {
    val amount = "%,.2f".format(cents / 100.0)
    return if (showCurrency) "$currency $amount" else amount
}

fun average(vararg scores: Int): Double {
    require(scores.isNotEmpty()) { "至少需要一個分數" }
    return scores.average()
}

fun <T> retry(times: Int, action: (attempt: Int) -> T): T {
    require(times > 0)
    var last: Exception? = null
    for (attempt in 1..times) {
        try {
            return action(attempt)
        } catch (error: IllegalStateException) {
            last = error
        }
    }
    throw checkNotNull(last)
}

fun atLeast(minimum: Int): (Int) -> Boolean = { it >= minimum }

inline fun <T> measured(name: String, log: (String) -> Unit, block: () -> T): T {
    log("$name 開始")
    return try {
        block()
    } finally {
        log("$name 結束")
    }
}

fun firstFailed(scores: List<Int>): Int? {
    scores.forEach { if (it < 60) return it }
    return null
}

tailrec fun gcd(a: Int, b: Int): Int = if (b == 0) a else gcd(b, a % b)

fun main() {
    println(formatPrice(123_456))
    println(formatPrice(cents = 5_000, showCurrency = false))
    println("§{average(80, 91)} §{average(*intArrayOf(60, 70, 80))}")

    val passed = atLeast(60)
    println(listOf(59, 60, 90).filter(passed))
    println(retry(3) { attempt -> check(attempt == 3) { "失敗" }; "第 $attempt 次成功" })

    val total = measured("加總", ::println) { (1..100).sum() }
    println(total)
    println("§{firstFailed(listOf(90, 41, 30))} §{gcd(48, 36)}")

    val mail = Mail().apply {
        to = "ada@example.com"
        subject = "上課通知"
    }.also { it.tags += "course" }
    println(mail)
    println(mail.run { "$to：$subject" })

    val normalize: (String) -> String = String::trim
    println(listOf(" a ", "b ").map(normalize).joinToString("|"))
}`,
    out: 'TWD 1,234.56\n50.00\n85.5 70.0\n[60, 90]\n第 3 次成功\n加總 開始\n加總 結束\n5050\n41 12\nMail(to=ada@example.com, subject=上課通知, tags=[course])\nada@example.com：上課通知\na|b',
    walk: ['具名參數可以略過中間使用預設值的參數。', 'atLeast 回傳函式，並記住 minimum，這稱為閉包。', 'forEach 是 inline，因此 return 會直接離開 firstFailed。', 'measured 以 finally 確保即使失敗也會記錄結束。', 'tailrec 將尾端遞迴編譯成迴圈，不會耗盡 stack。'],
    traps: [['resize(100, 200, true, false)', '看不出每個值的用途。改用具名參數。'], ['把 let、apply、run 層層巢狀', 'it 與 this 指向誰難以判斷。拆成有名稱的變數。']],
    task: ['寫函式 fun repeatText(text: String, times: Int = 2, separator: String = " "): String：times 為負時以 require 拒絕，否則以 List(times) 與 joinToString 組合。', c`fun repeatText(text: String, times: Int = 2, separator: String = " "): String {
    require(times >= 0) { "times must not be negative" }
    return List(times) { text }.joinToString(separator)
}`, ['times: Int = 2', 'separator: String = " "', 'require(times >= 0)', 'List(times) { text }', 'joinToString(separator)'], 'List(數量) { 內容 } 可建立清單。'],
    quiz: ['設定新物件的多個屬性，並回傳該物件，最適合哪一個範圍函式？', ['let', 'apply', 'run', 'with'], 1, 'apply 以 this 操作物件，最後回傳物件本身。'],
    test: { cases: ['成功時應立即停止，並回傳結果。', '最後一次才成功；次數為 1。', '次數用盡時拋出最後的錯誤；非暫時性錯誤不可重試。'], code: c`import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class RetryFunctionTest {
    class TemporaryError(message: String) : RuntimeException(message)

    private fun <T> retry(times: Int, onRetry: (Int) -> Unit = {}, action: (Int) -> T): T {
        require(times > 0) { "times must be positive" }
        for (attempt in 1..<times) {
            try {
                return action(attempt)
            } catch (_: TemporaryError) {
                onRetry(attempt)
            }
        }
        return action(times)
    }

    @Test
    fun stopsAfterSuccess() {
        val attempts = mutableListOf<Int>()
        assertEquals("ok", retry(5) { attempts += it; if (it < 3) throw TemporaryError("busy") else "ok" })
        assertEquals(listOf(1, 2, 3), attempts)
    }

    @Test
    fun throwsLastError() {
        val retried = mutableListOf<Int>()
        val error = assertFailsWith<TemporaryError> { retry(3, retried::add) { throw TemporaryError("busy $it") } }
        assertEquals("busy 3", error.message)
        assertEquals(listOf(1, 2), retried)
    }

    @Test
    fun doesNotRetryOtherErrors() {
        var calls = 0
        assertFailsWith<IllegalStateException> { retry(3) { calls++; error("bug") } }
        assertEquals(1, calls)
        assertFailsWith<IllegalArgumentException> { retry(0) { "never" } }
    }
}`, debug: 'lambda 沒有執行時，確認是否真的呼叫了它：action 只是函式本身，action() 才是執行。在 lambda 中 return 編譯失敗，表示該函式不是 inline，改用 return@標籤。', quiz: ['為什麼不應重試 IllegalStateException？', ['它太慢', '它代表程式錯誤，重試也不會成功，只會延後發現問題', '無法捕捉', '會造成編譯錯誤'], 1, '只重試明確屬於暫時性的錯誤。'] }
  },
  'kotlin-data-classes': {
    why: 'data class 會依主要建構子中的屬性，自動產生 equals、hashCode、toString、copy 與解構函式，適合表示資料。屬性使用 val，要改變時以 copy 建立新物件，原物件保持不變，這在多執行緒與介面狀態管理中特別重要。\n\ncopy 是淺複製：若屬性是可變清單，兩個物件仍共用它，因此屬性應使用唯讀的 List。不合法的資料在 init 中以 require 擋下，copy 時也會重新檢查。只有宣告在建構子的屬性會參與 equals，寫在類別內部的則不會。只包裝一個值、用來避免弄混型別時，使用 @JvmInline value class，多數情況下沒有額外物件。需要身分與生命週期的 JPA Entity 不適合使用 data class。單例使用 object。',
    code: c`@JvmInline
value class CourseId(val value: Long) {
    init {
        require(value > 0) { "編號須大於 0" }
    }
}

data class Course(
    val id: CourseId,
    val title: String,
    val tags: List<String> = emptyList(),
) {
    init {
        require(title.isNotBlank()) { "標題不可空白" }
    }

    val slug: String by lazy { title.lowercase().replace(' ', '-') }
}

data class Point(val x: Int, val y: Int) {
    operator fun plus(other: Point) = Point(x + other.x, y + other.y)

    companion object {
        val ORIGIN = Point(0, 0)

        fun parse(text: String): Point {
            val (x, y) = text.split(",").map { it.trim().toInt() }
            return Point(x, y)
        }
    }
}

object CourseIds {
    private var last = 0L

    @Synchronized
    fun next() = CourseId(++last)
}

fun main() {
    val course = Course(CourseIds.next(), "Kotlin Basics", listOf("jvm"))
    val renamed = course.copy(title = "Kotlin 進階")
    println(course)
    println("§{renamed.id == course.id} §{renamed == course} §{course == course.copy()}")
    println("§{course.slug} §{CourseIds.next()}")

    val (id, title) = renamed
    println("$id $title")
    println(setOf(Point(1, 2), Point(1, 2)).size)
    println(Point.parse("3, 4") + Point(1, 1) + Point.ORIGIN)

    data class Unsafe(val tags: MutableList<String>)
    val original = Unsafe(mutableListOf("a"))
    val copied = original.copy()
    copied.tags += "b"
    println("淺複製共用內容：§{original.tags}")

    for (action in listOf({ course.copy(title = " ") }, { CourseId(0) })) {
        println(runCatching { action() }.exceptionOrNull()?.message)
    }
    val scores = mapOf("Ada" to 92, "Bo" to 58)
    println(scores.map { (name, score) -> "$name:$score" })
}`,
    out: 'Course(id=CourseId(value=1), title=Kotlin Basics, tags=[jvm])\ntrue false true\nkotlin-basics CourseId(value=2)\nCourseId(value=1) Kotlin 進階\n1\nPoint(x=4, y=5)\n淺複製共用內容：[a, b]\n標題不可空白\n編號須大於 0\n[Ada:92, Bo:58]',
    walk: ['CourseId 讓函式無法誤把學生編號傳入課程編號的位置。', 'copy 會執行 init，因此空白標題同樣被拒絕。', 'slug 使用 lazy，第一次讀取時才計算並保存結果。', 'plus 是運算子函式，能使用 + 組合。', 'companion object 放置與類別相關、但不需物件的函式。', '解構依宣告順序，不是依名稱，重新排列屬性時要小心。'],
    traps: [['data class 屬性使用 var 並放進 HashSet', '修改後雜湊值改變，再也找不到。改用 val 與 copy。'], ['把密碼放在 data class', 'toString 會把內容寫進紀錄。覆寫 toString 或使用專用型別。']],
    task: ['寫 data class Money(val cents: Long)：init 以 require 確認不為負，並以 operator fun plus 回傳相加後的新物件。', c`data class Money(val cents: Long) {
    init {
        require(cents >= 0) { "cents must not be negative" }
    }

    operator fun plus(other: Money) = Money(Math.addExact(cents, other.cents))
}`, ['data class Money(val cents: Long)', 'require(cents >= 0)', 'operator fun plus(other: Money)', 'Math.addExact(cents, other.cents)'], '加上 operator 才能使用 + 符號。'],
    quiz: ['course.copy(title = "新") 之後，原本的 course 會如何？', ['標題也改變', '保持不變', '變成 null', '不能再使用'], 1, 'copy 建立新的物件。'],
    test: { cases: ['加入商品後應得到新的購物車。', '重複加入同一商品應合併數量；空購物車金額為 0。', '數量不合法應拒絕，且原購物車不變。'], code: c`import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class CartTest {
    data class Line(val sku: String, val cents: Long, val quantity: Int) {
        init {
            require(quantity in 1..99) { "quantity must be 1 to 99" }
        }
    }

    data class Cart(val lines: List<Line> = emptyList()) {
        val total: Long get() = lines.sumOf { it.cents * it.quantity }

        fun add(line: Line): Cart {
            val existing = lines.find { it.sku == line.sku } ?: return copy(lines = lines + line)
            return copy(lines = lines.map { if (it === existing) it.copy(quantity = it.quantity + line.quantity) else it })
        }
    }

    private val pen = Line("pen", 100, 2)

    @Test
    fun addReturnsNewCart() {
        val empty = Cart()
        val cart = empty.add(pen).add(Line("book", 500, 1))
        assertEquals(700, cart.total)
        assertEquals(Cart(), empty)
        assertEquals(0, empty.total)
    }

    @Test
    fun mergesSameProduct() {
        assertEquals(Cart(listOf(Line("pen", 100, 5))), Cart().add(pen).add(pen.copy(quantity = 3)))
    }

    @Test
    fun invalidQuantityChangesNothing() {
        val cart = Cart().add(pen.copy(quantity = 99))
        assertFailsWith<IllegalArgumentException> { cart.add(pen.copy(quantity = 1)) }
        assertFailsWith<IllegalArgumentException> { pen.copy(quantity = 0) }
        assertEquals(99, cart.lines.single().quantity)
    }
}`, debug: 'data class 的 toString 已列出內容，斷言失敗時可直接比較。兩個看似相同卻不相等，檢查屬性是否為 Array（以參考比較），應改用 List。', quiz: ['為什麼測試最後要確認 empty 仍是空的？', ['確認 add 沒有修改原物件', '檢查記憶體', '測試排序', '確認金額'], 0, '不可變的承諾也需要測試保護。'] }
  },
  'kotlin-collections': {
    why: 'Kotlin 區分唯讀與可變集合：List、Set、Map 沒有修改方法，MutableList 等才有。唯讀不等於不可變：它可能只是可變清單的另一個檢視，因此對外回傳時要用 toList() 複製。\n\n大量內建函式讓常見處理只需一行：map、filter、groupBy、associateBy、partition、chunked、windowed、fold。?. 相關的 mapNotNull 與 firstOrNull 可避免例外。一般集合的每一步都會立即產生新的清單；資料量大、步驟多，或只需要前幾筆時，加上 asSequence() 改成逐筆延遲處理。資料少時，直接使用集合反而較快。Kotlin 的集合就是 Java 的集合，因此能直接互相傳遞，但 Java 端可以修改被視為唯讀的清單。',
    code: c`data class Score(val student: String, val subject: String, val points: Int)

fun main() {
    val scores = listOf(
        Score("Ada", "Java", 92), Score("Bo", "Java", 58),
        Score("Ada", "Kotlin", 85), Score("Cat", "Kotlin", 71),
    )
    println(scores.groupBy({ it.student }, { it.points }).mapValues { (_, points) -> points.average() })
    println(scores.groupingBy { it.subject }.eachCount())
    val (passed, failed) = scores.partition { it.points >= 60 }
    println("§{passed.size} 及格，§{failed.map { it.student }} 需加強")
    println(scores.sortedWith(compareBy<Score> { it.subject }.thenByDescending { it.points }).map { "§{it.student}§{it.points}" })
    println(scores.maxByOrNull { it.points }?.student + " " + emptyList<Score>().maxByOrNull { it.points })

    println((1..7).chunked(3) + listOf((1..4).windowed(2) { it.sum() }))
    println(listOf("a", "b").zip(listOf(1, 2, 3)).toMap() + ("c" to 9))
    println(listOf("1", "x", "3").mapNotNull { it.toIntOrNull() }.fold(10) { total, value -> total + value })
    println(listOf(listOf(1, 2), listOf(3)).flatten() - setOf(2))

    val source = mutableListOf(1, 2)
    val view: List<Int> = source
    val snapshot = source.toList()
    source += 3
    println("$view $snapshot §{snapshot.getOrNull(9)} §{snapshot.getOrElse(9) { -1 }}")

    var listChecks = 0
    var sequenceChecks = 0
    val fromList = (1..1000).map { listChecks++; it * it }.first { it > 50 }
    val fromSequence = (1..1000).asSequence().map { sequenceChecks++; it * it }.first { it > 50 }
    println("$fromList $listChecks 次；$fromSequence $sequenceChecks 次")
    println(generateSequence(1) { it * 2 }.takeWhile { it < 100 }.toList())
    println(buildList { add("首頁"); if (passed.isNotEmpty()) add("成績") })
}`,
    out: '{Ada=88.5, Bo=58.0, Cat=71.0}\n{Java=2, Kotlin=2}\n3 及格，[Bo] 需加強\n[Ada92, Bo58, Ada85, Cat71]\nAda null\n[[1, 2, 3], [4, 5, 6], [7], [3, 5, 7]]\n{a=1, b=2, c=9}\n14\n[1, 3]\n[1, 2, 3] [1, 2] null -1\n64 1000 次；64 8 次\n[1, 2, 4, 8, 16, 32, 64]\n[首頁, 成績]',
    walk: ['groupBy 的第二個 lambda 指定每組要保留什麼。', 'partition 一次分成符合與不符合兩組。', 'view 會跟著 source 改變，toList 建立的 snapshot 不會。', 'List 先轉換全部 1000 筆，Sequence 找到第 8 筆就停止。', 'associateBy 遇到重複鍵時，後面的會覆蓋前面的；需要全部保留時用 groupBy。'],
    traps: [['val items: List<T> = mutableList 後以為不會改變', '仍是同一份資料。以 toList() 複製後再公開。'], ['list.first { ... } 找不到資料', '拋出 NoSuchElementException。可能找不到時使用 firstOrNull。']],
    task: ['寫函式 fun topWords(text: String, limit: Int): List<String>：轉小寫、以空白分割、移除空字串，依次數遞減再依字母排序，取前 limit 個單字。', c`fun topWords(text: String, limit: Int): List<String> =
    text.lowercase()
        .split(" ")
        .filter { it.isNotEmpty() }
        .groupingBy { it }
        .eachCount()
        .entries
        .sortedWith(compareByDescending<Map.Entry<String, Int>> { it.value }.thenBy { it.key })
        .take(limit)
        .map { it.key }`, ['.lowercase()', '.filter { it.isNotEmpty() }', '.eachCount()', 'compareByDescending', '.thenBy { it.key }', '.take(limit)'], '先統計，再排序，最後取前幾個。'],
    quiz: ['什麼時候適合加上 asSequence()？', ['所有清單', '資料量大、步驟多或只取前幾筆', '只有三筆資料', '需要排序時一定要用'], 1, 'Sequence 逐筆處理並可提早停止，但小量資料時沒有優勢。'],
    test: { cases: ['應將相鄰日期合併成連續區間。', '單一日期、未排序與重複日期。', '空清單應回傳空清單，且不修改輸入。'], code: c`import kotlin.test.Test
import kotlin.test.assertEquals

class RangesTest {
    private fun ranges(days: Collection<Int>): List<IntRange> =
        days.distinct().sorted().fold(emptyList()) { result, day ->
            val last = result.lastOrNull()
            if (last != null && last.last + 1 == day) {
                result.dropLast(1) + listOf(last.first..day)
            } else {
                result + listOf(day..day)
            }
        }

    @Test
    fun mergesConsecutiveDays() {
        assertEquals(listOf(1..3, 7..8), ranges(listOf(1, 2, 3, 7, 8)))
    }

    @Test
    fun handlesUnsortedAndRepeatedDays() {
        val input = mutableListOf(5, 3, 4, 3)
        assertEquals(listOf(3..5), ranges(input))
        assertEquals(listOf(5, 3, 4, 3), input)
    }

    @Test
    fun handlesSmallInputs() {
        assertEquals(emptyList(), ranges(emptyList()))
        assertEquals(listOf(9..9), ranges(setOf(9)))
        assertEquals(listOf(1..1, 3..3), ranges(listOf(1, 3)))
    }
}`, debug: '在步驟之間加上 .also(::println) 查看中間結果；sequence 則使用 onEach。結果缺少資料時，檢查 associateBy 是否因重複鍵而覆蓋。', quiz: ['為什麼要測試 [1, 3]？', ['測試排序', '相差 2 不應合併，能發現比較條件寫錯', '測試空清單', '檢查重複'], 1, '差一錯誤最容易出現在連續與不連續的交界。'] }
  },
  'extensions-dsl': {
    why: '擴充函式讓你為現有類別加上方法，不必繼承或修改原始碼，例如 String.toSlug()。它其實是靜態函式，編譯時依宣告型別決定，因此無法存取 private 成員、不能覆寫，與成員函式同名時永遠使用成員。適合放置與特定情境相關的轉換，範圍應限制在需要的檔案或模組。\n\n帶接收者的 lambda（型別寫成 Builder.() -> Unit）讓區塊中的 this 就是該物件，呼叫時不必重複變數名稱，這就是 Gradle Kotlin DSL、Compose 與 Ktor 等語法的基礎。巢狀 DSL 要加上 @DslMarker，避免在內層誤呼叫外層方法。DSL 適合描述結構化設定；只有兩三個選項時，具名參數更簡單。',
    code: c`@DslMarker
annotation class HtmlDsl

@HtmlDsl
class ListBuilder {
    private val items = mutableListOf<String>()

    fun item(text: String) {
        items += "  <li>§{text.escapeHtml()}</li>"
    }

    operator fun String.unaryPlus() = item(this)

    internal fun build() = items.joinToString("\n", "<ul>\n", "\n</ul>")
}

@HtmlDsl
class PageBuilder(private val title: String) {
    private val parts = mutableListOf<String>()

    fun paragraph(text: String) {
        parts += "<p>§{text.escapeHtml()}</p>"
    }

    fun list(block: ListBuilder.() -> Unit) {
        parts += ListBuilder().apply(block).build()
    }

    internal fun build() = (listOf("<h1>§{title.escapeHtml()}</h1>") + parts).joinToString("\n")
}

fun page(title: String, block: PageBuilder.() -> Unit): String = PageBuilder(title).apply(block).build()

fun String.escapeHtml(): String = replace("&", "&amp;").replace("<", "&lt;").replace("\"", "&quot;")

fun String?.orDash(): String = if (isNullOrBlank()) "—" else this

val List<Int>.median: Double
    get() {
        require(isNotEmpty()) { "清單不可為空" }
        val sorted = sorted()
        return (sorted[(size - 1) / 2] + sorted[size / 2]) / 2.0
    }

infix fun Int.percentOf(total: Int): Double = this * 100.0 / total

open class Shape
class Circle : Shape()

fun Shape.label() = "形狀"
fun Circle.label() = "圓形"

fun main() {
    val courses = listOf("Java", "C & <C++>")
    val html = page("課程") {
        paragraph("共 §{courses.size} 門")
        list {
            courses.forEach { item(it) }
            +"更多…"
        }
    }
    println(html)

    println("§{null.orDash()} §{" ".orDash()} §{"Ada".orDash()}")
    println("§{listOf(9, 1, 5).median} §{listOf(1, 2, 3, 10).median} §{45 percentOf 60}")
    val shape: Shape = Circle()
    println("§{shape.label()} §{Circle().label()}")
}`,
    out: '<h1>課程</h1>\n<p>共 2 門</p>\n<ul>\n  <li>Java</li>\n  <li>C &amp; &lt;C++></li>\n  <li>更多…</li>\n</ul>\n— — Ada\n5.0 2.5 75.0\n形狀 圓形',
    walk: ['PageBuilder.() -> Unit 使區塊中可直接呼叫 paragraph 與 list。', '內容統一經過 escapeHtml，不會產生 XSS。', '@DslMarker 使 list 區塊內不能直接呼叫 paragraph，避免放錯位置。', '可空型別也能有擴充函式，內部自行處理 null。', '擴充函式依宣告型別選擇，因此 shape.label() 顯示「形狀」。'],
    traps: [['為 String、Any 加入大量全域擴充函式', '自動完成充滿無關項目。限制為 private 或放進特定 package。'], ['期待擴充函式能被子類別覆寫', '它是靜態決定。需要多型時使用成員函式。']],
    task: ['寫擴充函式 fun String.toSlug(): String：轉小寫，把所有非英數字元（正規表示式 [^a-z0-9]+）換成 "-"，再去除前後的 "-"。', c`fun String.toSlug(): String =
    lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-')`, ['fun String.toSlug(): String', 'lowercase()', 'replace(Regex("[^a-z0-9]+"), "-")', "trim('-')"], '函式中的 this 就是原字串，可以省略。'],
    quiz: ['block: HtmlBuilder.() -> Unit 表示什麼？', ['回傳 HtmlBuilder 的函式', '在執行時以 HtmlBuilder 作為 this 的函式', 'HtmlBuilder 的子類別', '沒有參數的一般函式'], 1, '因此區塊內可直接呼叫建構器的方法。'],
    test: { cases: ['巢狀設定應產生正確的結果。', '只使用預設值；多次呼叫應累加。', '必要設定缺少或重複時應明確失敗。'], code: c`import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class RouteDslTest {
    data class Route(val method: String, val path: String, val roles: Set<String>)

    @DslMarker
    annotation class RouteDsl

    @RouteDsl
    class Routes(private val prefix: String, private val roles: Set<String>, private val target: MutableList<Route>) {
        fun get(path: String) = add("GET", path)

        fun post(path: String) = add("POST", path)

        fun group(path: String, vararg roles: String, block: Routes.() -> Unit) {
            Routes(prefix + path, this.roles + roles, target).block()
        }

        private fun add(method: String, path: String) {
            val route = Route(method, prefix + path, roles)
            require(target.none { it.method == method && it.path == route.path }) { "duplicate route: $method §{route.path}" }
            target += route
        }
    }

    private fun routes(block: Routes.() -> Unit): List<Route> =
        buildList { Routes("", emptySet(), this).block() }

    @Test
    fun nestedGroupsCombineSettings() {
        val result = routes {
            get("/")
            group("/admin", "teacher") {
                group("/courses", "owner") { post("/new") }
                get("/stats")
            }
        }
        assertEquals(
            listOf(
                Route("GET", "/", emptySet()),
                Route("POST", "/admin/courses/new", setOf("teacher", "owner")),
                Route("GET", "/admin/stats", setOf("teacher")),
            ),
            result,
        )
    }

    @Test
    fun emptyConfigurationIsAllowed() {
        assertEquals(emptyList(), routes { })
    }

    @Test
    fun duplicateRouteFails() {
        val error = assertFailsWith<IllegalArgumentException> {
            routes {
                get("/a/b")
                group("/a") { get("/b") }
            }
        }
        assertEquals("duplicate route: GET /a/b", error.message)
        assertEquals(2, routes { get("/a"); post("/a") }.size)
    }
}`, debug: '呼叫到非預期的函式時，在 IDE 查看它是成員還是擴充，並確認 import。區塊內容沒有作用，通常是建構器建立後沒有執行 block。', quiz: ['為什麼要在 @DslMarker 標註建構器？', ['提高速度', '避免內層區塊不小心呼叫到外層的方法', '產生文件', '支援 null'], 1, '沒有標註時，錯誤的巢狀也能編譯。'] }
  },
  'sealed-when': {
    why: '許多錯誤來自無法清楚表示狀態，例如同時存在 isLoading = true 與 error 不為空。sealed interface 把所有可能列為固定的幾種，每種只帶有自己需要的資料，因此不合理的組合根本無法建立。\n\n以 when 處理 sealed 型別並當成運算式使用時，編譯器會確認涵蓋所有情況；新增狀態後，沒有處理的地方都會編譯失敗，像一份待辦清單。因此不要加 else，否則就失去這項保護。沒有資料的狀態使用 data object，有資料的使用 data class。可預期的失敗（餘額不足、查無資料）可用 sealed 結果表示，迫使呼叫端處理；程式錯誤與外部故障仍使用例外。只有固定名稱、沒有額外資料時，使用 enum 即可。',
    code: c`sealed interface ScreenState {
    data object Loading : ScreenState
    data class Ready(val courses: List<String>, val refreshing: Boolean = false) : ScreenState
    data class Failed(val message: String, val canRetry: Boolean) : ScreenState
}

sealed interface Action {
    data object Refresh : Action
    data class Loaded(val courses: List<String>) : Action
    data class Error(val status: Int) : Action
}

fun reduce(state: ScreenState, action: Action): ScreenState = when (action) {
    Action.Refresh -> when (state) {
        is ScreenState.Ready -> state.copy(refreshing = true)
        is ScreenState.Failed, ScreenState.Loading -> ScreenState.Loading
    }
    is Action.Loaded -> ScreenState.Ready(action.courses)
    is Action.Error -> when {
        state is ScreenState.Ready -> state.copy(refreshing = false)
        action.status in 500..599 -> ScreenState.Failed("服務忙碌", canRetry = true)
        else -> ScreenState.Failed("無法載入（§{action.status}）", canRetry = false)
    }
}

fun render(state: ScreenState): String = when (state) {
    ScreenState.Loading -> "載入中…"
    is ScreenState.Ready if state.courses.isEmpty() -> "尚無課程"
    is ScreenState.Ready -> state.courses.joinToString() + if (state.refreshing) "（更新中）" else ""
    is ScreenState.Failed -> state.message + if (state.canRetry) " [重試]" else ""
}

enum class Role(val level: Int) {
    STUDENT(1), TEACHER(5), ADMIN(9);

    fun covers(other: Role) = level >= other.level
}

fun main() {
    val actions = listOf(
        Action.Error(503), Action.Refresh, Action.Loaded(emptyList()),
        Action.Loaded(listOf("Java", "Kotlin")), Action.Refresh, Action.Error(503),
    )
    var state: ScreenState = ScreenState.Loading
    println(render(state))
    for (action in actions) {
        state = reduce(state, action)
        println("§{action::class.simpleName} → §{render(state)}")
    }
    println(render(reduce(ScreenState.Loading, Action.Error(404))))
    println("§{Role.TEACHER.covers(Role.STUDENT)} §{Role.entries.filter { it.covers(Role.TEACHER) }}")
    println(runCatching { Role.valueOf("GUEST") }.isFailure)
}`,
    out: '載入中…\nError → 服務忙碌 [重試]\nRefresh → 載入中…\nLoaded → 尚無課程\nLoaded → Java, Kotlin\nRefresh → Java, Kotlin（更新中）\nError → Java, Kotlin\n無法載入（404）\ntrue [TEACHER, ADMIN]\ntrue',
    walk: ['reduce 是純函式：相同的狀態與動作永遠得到相同結果，不需要畫面就能測試。', '已有資料時更新失敗，仍保留原本的課程。', 'when 中的 if 是 Kotlin 2.2 起正式提供的守衛條件，較嚴格的分支要放前面。', 'is 判斷後自動轉型，因此可直接使用 state.courses。', 'enum 的 entries 列出所有成員，取代較舊的 values()。'],
    traps: [['when 加上 else -> Unit 讓它通過', '新增狀態時不會得到提醒。逐一列出所有情況。'], ['以多個 Boolean 表示狀態', '會出現互相矛盾的組合。改用 sealed interface。']],
    task: ['寫 sealed interface Result，包含 data class Success(val id: Int) 與 data object NotFound；再寫 fun message(result: Result): String，分別回傳 "編號 ${id}" 與 "找不到"，不使用 else。', c`sealed interface Result {
    data class Success(val id: Int) : Result
    data object NotFound : Result
}

fun message(result: Result): String = when (result) {
    is Result.Success -> "編號 §{result.id}"
    Result.NotFound -> "找不到"
}`, ['sealed interface Result', 'data class Success(val id: Int) : Result', 'data object NotFound : Result', 'is Result.Success ->', 'Result.NotFound ->'], 'data object 只有一個實例，不需要 is。'],
    quiz: ['為什麼處理 sealed 型別時不建議使用 else？', ['語法不允許', '新增類型時編譯器就無法指出遺漏', '速度較慢', 'else 不能回傳值'], 1, '列出所有情況，才能獲得完整性檢查。'],
    test: { cases: ['正常流程應由建立、付款到出貨。', '重複收到同一事件時應保持不變。', '不合法的轉換應回傳拒絕，且說明原因。'], code: c`import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs

class OrderStateTest {
    sealed interface Order {
        data object Created : Order
        data class Paid(val paymentId: String) : Order
        data class Shipped(val paymentId: String, val tracking: String) : Order
    }

    sealed interface Outcome {
        data class Changed(val order: Order) : Outcome
        data object Unchanged : Outcome
        data class Rejected(val reason: String) : Outcome
    }

    private fun pay(order: Order, paymentId: String): Outcome = when (order) {
        Order.Created -> Outcome.Changed(Order.Paid(paymentId))
        is Order.Paid -> if (order.paymentId == paymentId) Outcome.Unchanged else Outcome.Rejected("already paid")
        is Order.Shipped -> if (order.paymentId == paymentId) Outcome.Unchanged else Outcome.Rejected("already paid")
    }

    private fun ship(order: Order, tracking: String): Outcome = when (order) {
        Order.Created -> Outcome.Rejected("not paid")
        is Order.Paid -> Outcome.Changed(Order.Shipped(order.paymentId, tracking))
        is Order.Shipped -> Outcome.Unchanged
    }

    @Test
    fun followsNormalFlow() {
        val paid = assertIs<Outcome.Changed>(pay(Order.Created, "P1")).order
        assertEquals(Outcome.Changed(Order.Shipped("P1", "T1")), ship(paid, "T1"))
    }

    @Test
    fun repeatedEventIsIgnored() {
        assertEquals(Outcome.Unchanged, pay(Order.Paid("P1"), "P1"))
        assertEquals(Outcome.Unchanged, pay(Order.Shipped("P1", "T1"), "P1"))
        assertEquals(Outcome.Unchanged, ship(Order.Shipped("P1", "T1"), "T1"))
    }

    @Test
    fun invalidTransitionIsRejected() {
        assertEquals(Outcome.Rejected("not paid"), ship(Order.Created, "T1"))
        assertEquals(Outcome.Rejected("already paid"), pay(Order.Paid("P1"), "P2"))
    }
}`, debug: '狀態錯誤時，記錄每次的「目前狀態、動作、新狀態」，找出第一個不正確的轉換。when 編譯失敗列出缺少的情況時，直接補上，不要加 else。', quiz: ['為什麼要測試重複的付款事件？', ['增加覆蓋率', '付款服務可能重送通知，處理兩次必須安全', '檢查效能', '測試 null'], 1, '相同事件重複處理的結果應該一致。'] }
  },
  'kotlin-generics': {
    why: 'Kotlin 泛型以宣告處的 out 與 in 表達方向，不必像 Java 在每個使用處寫萬用字元。out T 表示只產出 T，因此 Producer<Cat> 可當成 Producer<Animal>；in T 表示只接受 T，因此 Comparator<Animal> 可用於 Cat。唯讀的 List<out E> 是協變的，MutableList 則不是，否則就能把狗放進貓的清單。\n\n型別上限寫成 <T : Comparable<T>>，多個條件使用 where；預設上限是 Any?，若不允許 null，要寫 <T : Any>。執行時型別會被擦除，但 inline 函式可加上 reified，讓 T 在展開後保留實際型別，因此能寫 value is T 或 T::class，不必另外傳入 Class。星號 List<*> 表示不知道元素型別，只能以 Any? 讀出。',
    code: c`open class Animal(val name: String)
class Cat(name: String) : Animal(name)

interface Source<out T> {
    fun next(): T
}

fun interface Handler<in T> {
    fun handle(value: T): String
}

class CatSource : Source<Cat> {
    override fun next() = Cat("咪咪")
}

fun show(source: Source<Animal>, handler: Handler<Cat>): String =
    source.next().name + "／" + handler.handle(Cat("小花"))

class TypedMap {
    data class Key<T : Any>(val name: String)

    private val values = mutableMapOf<Key<*>, Any>()

    operator fun <T : Any> set(key: Key<T>, value: T) {
        values[key] = value
    }

    @Suppress("UNCHECKED_CAST") // set 已保證 Key<T> 對應的值就是 T
    operator fun <T : Any> get(key: Key<T>): T? = values[key] as T?
}

inline fun <reified T> List<*>.only(): List<T> = filter { it is T }.map { it as T }

inline fun <reified T : Enum<T>> parseEnum(text: String): T =
    enumValues<T>().find { it.name.equals(text, ignoreCase = true) }
        ?: throw IllegalArgumentException("§{T::class.simpleName} 沒有 $text，可用：§{enumValues<T>().joinToString()}")

fun <T> clamp(value: T, min: T, max: T): T where T : Comparable<T> =
    if (value < min) min else if (value > max) max else value

enum class Level { BASIC, ADVANCED }

fun main() {
    val byName = Handler<Animal> { "看見 §{it.name}" }
    println(show(CatSource(), byName))

    val cats: List<Cat> = listOf(Cat("A"))
    val animals: List<Animal> = cats
    println(animals.single().name)

    val settings = TypedMap()
    val port = TypedMap.Key<Int>("port")
    val host = TypedMap.Key<String>("host")
    settings[port] = 8080
    println("§{settings[port]?.plus(1)} §{settings[host]?.length}")

    println(listOf(1, "a", null, 2.5, "b").only<String>())
    println(parseEnum<Level>("basic"))
    println(runCatching { parseEnum<Level>("expert") }.exceptionOrNull()?.message)
    println("§{clamp(15, 0, 10)} §{clamp("m", "a", "f")}")
}`,
    out: '咪咪／看見 小花\nA\n8081 null\n[a, b]\nBASIC\nLevel 沒有 expert，可用：BASIC, ADVANCED\n10 f',
    walk: ['Source 只回傳 T，標示 out 後，CatSource 可當成 Source<Animal>。', 'Handler 只接受 T，標示 in 後，能處理所有動物的函式也能處理貓。', 'Key<Int> 只能搭配 Int 值，錯誤的組合無法編譯。', 'reified 使 it is T 能在執行時檢查實際型別。', 'fun interface 可直接以 lambda 建立。'],
    traps: [['以 as List<String> 轉換未知清單', '執行時不檢查元素，之後才出錯。使用 filterIsInstance<String>()。'], ['<T> 接受到 null 卻未處理', '預設包含可空型別。改用 <T : Any>。']],
    task: ['寫 inline 擴充函式 fun <reified T> List<*>.countOf(): Int，以 count { it is T } 計算指定型別的元素數量。', c`inline fun <reified T> List<*>.countOf(): Int = count { it is T }`, ['inline fun <reified T>', 'List<*>.countOf(): Int', 'count { it is T }'], 'reified 只能用在 inline 函式。'],
    quiz: ['為什麼 MutableList<Cat> 不能當成 MutableList<Animal>？', ['名稱不同', '否則就能把 Dog 加進貓的清單', '效能考量', 'Cat 不是 Animal'], 1, '唯讀的 List 只會取出資料，因此可以。'],
    test: { cases: ['事件應只送給對應型別的處理者。', '註冊父型別時，應同時收到子型別。', '沒有處理者時不可失敗，並回報處理數量為 0。'], code: c`import kotlin.reflect.KClass
import kotlin.test.Test
import kotlin.test.assertEquals

class TypedBusTest {
    interface Event
    data class Enrolled(val student: String) : Event
    data class Paid(val cents: Long) : Event

    class TypedBus {
        private val handlers = mutableListOf<Pair<KClass<*>, (Event) -> Unit>>()

        inline fun <reified E : Event> on(noinline handler: (E) -> Unit) = register(E::class) { handler(it as E) }

        fun register(type: KClass<*>, handler: (Event) -> Unit) {
            handlers += type to handler
        }

        fun publish(event: Event): Int =
            handlers.filter { (type) -> type.isInstance(event) }.onEach { (_, handler) -> handler(event) }.size
    }

    private val bus = TypedBus()
    private val received = mutableListOf<String>()

    @Test
    fun deliversByType() {
        bus.on<Enrolled> { received += it.student }
        bus.on<Paid> { received += it.cents.toString() }
        assertEquals(1, bus.publish(Paid(900)))
        assertEquals(1, bus.publish(Enrolled("Ada")))
        assertEquals(listOf("900", "Ada"), received)
    }

    @Test
    fun parentTypeReceivesEverything() {
        bus.on<Event> { received += it.toString() }
        bus.publish(Paid(1))
        bus.publish(Enrolled("Bo"))
        assertEquals(listOf("Paid(cents=1)", "Enrolled(student=Bo)"), received)
    }

    @Test
    fun eventWithoutHandler() {
        bus.on<Paid> { received += "paid" }
        assertEquals(0, bus.publish(Enrolled("Ada")))
        assertEquals(emptyList(), received)
    }
}`, debug: '型別不相容時，先問「這個型別是用來取出還是放入資料」，再決定 out 或 in。ClassCastException 出現在看似無關的位置，追查更早的 unchecked 轉型。', quiz: ['為什麼 on 函式需要 reified？', ['提高速度', '執行時必須取得 E 的實際類別，才能比對事件', '支援 null', '允許繼承'], 1, '沒有 reified 時，E 在執行時已被擦除。'] }
  },
  coroutines: {
    why: 'Coroutine 讓非同步程式寫得像一般循序程式。suspend 函式可以暫停等待，暫停時不占用執行緒，因此可同時進行大量工作。suspend 函式預設依序執行，要並行必須明確使用 async。\n\n核心觀念是結構化並行：每個 coroutine 都屬於一個 scope，scope 會等待所有子工作完成；其中一個失敗時，其他會自動取消，錯誤也會往上傳。因此不要使用 GlobalScope。需要彼此獨立、互不取消時使用 supervisorScope。取消是合作式的，只在暫停點檢查，長時間計算要呼叫 ensureActive()。CancellationException 是取消的訊號，用 catch (e: Exception) 或 runCatching 攔截後必須重新拋出。阻塞操作放到 Dispatchers.IO，運算使用 Default。',
    code: c`import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.supervisorScope
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlin.time.measureTime

suspend fun load(name: String, fail: Boolean = false): String {
    delay(100.milliseconds)
    check(!fail) { "$name 載入失敗" }
    return name
}

suspend fun dashboard(fail: Boolean): String = coroutineScope {
    val courses = async { load("課程") }
    val messages = async { load("訊息", fail) }
    "§{courses.await()}＋§{messages.await()}"
}

suspend fun tolerant(): List<String> = supervisorScope {
    listOf(async { load("課程") }, async { load("訊息", fail = true) }).map {
        try {
            it.await()
        } catch (error: IllegalStateException) {
            "略過（§{error.message}）"
        }
    }
}

fun CoroutineScope.compute(log: MutableList<String>): Job = launch(Dispatchers.Default) {
    try {
        while (true) {
            ensureActive()
            Thread.onSpinWait()
        }
    } catch (error: CancellationException) {
        log += "收到取消"
        throw error
    } finally {
        log += "清理資源"
    }
}

fun main() = runBlocking {
    val sequential = measureTime { load("a"); load("b"); load("c") }
    val parallel = measureTime { List(3) { async { load("$it") } }.awaitAll() }
    println("並行較快：§{parallel < sequential}")

    println(dashboard(fail = false))
    println(runCatching { dashboard(fail = true) }.exceptionOrNull()?.message)
    println(tolerant())
    println(withTimeoutOrNull(20.milliseconds) { load("太慢") } ?: "逾時")

    val log = mutableListOf<String>()
    val job = compute(log)
    delay(20.milliseconds)
    job.cancelAndJoin()
    println(log)

    val limit = Semaphore(20)
    var active = 0
    var peak = 0
    val jobs = List(1_000) {
        launch {
            limit.withPermit {
                peak = maxOf(peak, ++active)
                delay(1.milliseconds)
                active--
            }
        }
    }
    val done = withTimeoutOrNull(30.seconds) { jobs.forEach { it.join() }; true }
    println("1000 個工作完成：$done，同時最多 $peak")
    println(withContext(Dispatchers.IO) { "在 IO 執行緒讀取檔案" })
}`,
    out: '並行較快：true\n課程＋訊息\n訊息 載入失敗\n[課程, 略過（訊息 載入失敗）]\n逾時\n[收到取消, 清理資源]\n1000 個工作完成：true，同時最多 20\n在 IO 執行緒讀取檔案',
    walk: ['async 立即開始，await 等待結果；三個 100 毫秒的工作可同時進行。', 'dashboard 中一個失敗，coroutineScope 會取消另一個並拋出錯誤。', 'supervisorScope 讓失敗不影響其他工作，並在 await 時個別處理。', '只有迴圈中的 ensureActive 能讓純運算回應取消。', '計數變數安全，是因為 runBlocking 的子工作都在同一個執行緒；使用多執行緒時必須以 Mutex 或 Atomic 保護。', 'runBlocking 只用於 main 與測試的進入點，不可放在 suspend 函式中。'],
    traps: [['catch (e: Exception) 後繼續執行', '取消訊號被吃掉，工作無法停止。捕捉具體例外，或重新拋出 CancellationException。'], ['在 suspend 函式中直接呼叫 Thread.sleep 或 JDBC', '會占住執行緒。改用 delay，或以 withContext(Dispatchers.IO) 包住。']],
    task: ['寫 suspend fun <A, B> both(first: suspend () -> A, second: suspend () -> B): Pair<A, B>：在 coroutineScope 中以 async 並行，回傳兩個結果。', c`suspend fun <A, B> both(first: suspend () -> A, second: suspend () -> B): Pair<A, B> = coroutineScope {
    val a = async { first() }
    val b = async { second() }
    a.await() to b.await()
}`, ['coroutineScope {', 'async { first() }', 'async { second() }', 'a.await() to b.await()'], '兩個 async 都啟動後才 await，否則會變成依序執行。'],
    taskPre: 'import kotlinx.coroutines.*',
    quiz: ['coroutineScope 中兩個 async 之一失敗，會發生什麼？', ['另一個繼續，錯誤被忽略', '另一個被取消，錯誤傳給呼叫端', '整個程式結束', '自動重試'], 1, '這就是結構化並行；要各自獨立則用 supervisorScope。'],
    test: { cases: ['並行工作的總時間應等於最慢的一個。', '逾時應取消工作，並執行清理。', '其中一個失敗時，其他工作必須取消。'], code: c`import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull
import kotlin.test.assertTrue

@OptIn(ExperimentalCoroutinesApi::class)
class ParallelTest {
    private suspend fun <T> parallel(vararg tasks: suspend () -> T): List<T> =
        coroutineScope { tasks.map { async { it() } }.awaitAll() }

    @Test
    fun runsTogetherAndKeepsOrder() = runTest {
        val result = parallel({ delay(3_000); "slow" }, { delay(1_000); "fast" })
        assertEquals(listOf("slow", "fast"), result)
        assertEquals(3_000, currentTime)
    }

    @Test
    fun timeoutCleansUp() = runTest {
        var cleaned = false
        val result = withTimeoutOrNull(500) {
            try {
                parallel({ awaitCancellation() })
            } finally {
                cleaned = true
            }
        }
        assertNull(result)
        assertTrue(cleaned)
        assertEquals(500, currentTime)
    }

    @Test
    fun failureCancelsSiblings() = runTest {
        val cancelled = CompletableDeferred<Boolean>()
        val error = assertFailsWith<IllegalStateException> {
            parallel(
                { try { awaitCancellation() } finally { cancelled.complete(true) } },
                { delay(10); error("network") },
            )
        }
        assertEquals("network", error.message)
        assertTrue(cancelled.await())
    }
}`, debug: '工作永遠不結束時，加上 -Dkotlinx.coroutines.debug 可在執行緒名稱看到 coroutine 編號。取消沒有作用，檢查是否捕捉了 CancellationException，或迴圈中沒有暫停點。', quiz: ['runTest 為什麼能很快完成 3 秒的 delay？', ['忽略 delay', '使用虛擬時間，沒有工作時直接跳到下一個時間點', '使用更多執行緒', '縮短為 1 毫秒'], 1, '因此能精確驗證時間，又不需要真的等待。'] }
  },
  flow: {
    why: 'Flow 表示會陸續產生多個值的非同步資料流，例如資料庫變化、搜尋輸入與進度。flow { } 是冷的：沒有 collect 就不執行，而且每個收集者各自從頭執行一次。它遵守取消，也會自動處理背壓：下游還沒處理完，上游就暫停。\n\n熱流則獨立於收集者存在：StateFlow 永遠保存一個最新值，新收集者立即取得，相同的值不會重複發送，適合介面狀態；SharedFlow 向所有收集者廣播，適合共享事件。對外公開時使用 asStateFlow() 防止外部修改，並以 update 進行安全更新。錯誤用 catch 處理，它只攔截上游；切換執行緒使用 flowOn，只影響上游。搜尋框常用 debounce 搭配 flatMapLatest，取消過時的查詢。',
    code: c`import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.cancelChildren
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onCompletion
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.take
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.runBlocking

fun progress(fail: Boolean = false): Flow<Int> = flow {
    print("[開始]")
    for (percent in 0..100 step 50) {
        if (fail && percent == 100) error("連線中斷")
        emit(percent)
        delay(1)
    }
}

class CourseStore(scope: CoroutineScope) {
    private val courses = MutableStateFlow(listOf("Java", "Kotlin", "Go"))
    private val query = MutableStateFlow("")

    val visible: StateFlow<List<String>> = combine(courses, query) { courses, query ->
        courses.filter { it.contains(query, ignoreCase = true) }
    }.stateIn(scope, SharingStarted.Eagerly, emptyList())

    val currentQuery: StateFlow<String> = query.asStateFlow()

    fun search(text: String) {
        query.value = text
    }

    fun add(title: String) = courses.update { it + title }
}

@OptIn(FlowPreview::class, ExperimentalCoroutinesApi::class)
fun searchResults(input: Flow<String>, search: suspend (String) -> String): Flow<String> =
    input.debounce(50).flatMapLatest { text -> flow { emit(search(text)) } }

fun main() = runBlocking {
    val cold = progress()
    println("尚未執行")
    println(cold.toList())
    println(cold.map { "$it%" }.take(2).toList())

    progress(fail = true)
        .catch { println("[錯誤：§{it.message}]"); emit(-1) }
        .onCompletion { println("結束") }
        .collect { print("$it ") }

    val store = CourseStore(this)
    store.search("java")
    println(store.visible.first { it.isNotEmpty() && it.size < 3 })
    store.add("JavaScript")
    println(store.visible.first { it.size == 2 })
    println(store.currentQuery.value)
    coroutineContext.cancelChildren()

    val typing = flow {
        for (text in listOf("k", "ko", "kot")) {
            emit(text)
            delay(5)
        }
        delay(100)
        emit("java")
    }
    val searched = mutableListOf<String>()
    println(searchResults(typing) { searched += it; "結果 $it" }.toList())
    println("只查詢 $searched")
    println(flowOf(1, 2, 3).map { it * it }.flowOn(Dispatchers.Default).toList())
}`,
    out: '尚未執行\n[開始][0, 50, 100]\n[開始][0%, 50%]\n[開始]0 50 [錯誤：連線中斷]\n-1 結束\n[Java]\n[Java, JavaScript]\njava\n[結果 kot, 結果 java]\n只查詢 [kot, java]\n[1, 4, 9]',
    walk: ['建立 cold 時沒有印出「開始」；收集兩次就執行兩次。', 'take(2) 取得足夠的值後，會取消上游。', 'catch 提供替代值後，流程正常結束。', 'visible 由課程與關鍵字組合而成，任何一個改變都會重新計算。', 'debounce 等待輸入停頓，因此只查詢 kot 與 java。', 'stateIn 需要 scope；ViewModel 中使用 viewModelScope，並常搭配 WhileSubscribed(5_000)。'],
    traps: [['在 flow { } 內使用 withContext 後 emit', '違反執行環境限制而失敗。改在後方使用 flowOn。'], ['對外公開 MutableStateFlow', '任何人都能改變狀態。以 asStateFlow() 公開唯讀版本。']],
    task: ['寫函式 fun countdown(from: Int): Flow<Int>：以 flow 由 from 遞減到 0 逐一 emit，每次之後 delay(1000)。', c`fun countdown(from: Int): Flow<Int> = flow {
    for (value in from downTo 0) {
        emit(value)
        delay(1000)
    }
}`, ['Flow<Int> = flow {', 'from downTo 0', 'emit(value)', 'delay(1000)'], 'flow 區塊中可以直接呼叫 suspend 函式。'],
    taskPre: 'import kotlinx.coroutines.delay\nimport kotlinx.coroutines.flow.*',
    quiz: ['對同一個冷 Flow 執行兩次 collect 會怎樣？', ['第二次沒有資料', '產生資料的程式會執行兩次', '拋出例外', '兩者共用結果'], 1, '需要共用時，以 stateIn 或 shareIn 轉成熱流。'],
    test: { cases: ['新輸入應取消舊查詢，只留下最後結果。', '相同的查詢不應重複執行；空白不查詢。', '一次查詢失敗後，後續查詢仍應正常。'], code: c`import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals

@OptIn(ExperimentalCoroutinesApi::class)
class SearchFlowTest {
    private val started = mutableListOf<String>()

    private suspend fun search(text: String): String {
        started += text
        delay(100)
        check(text != "bad") { "server error" }
        return "$text!"
    }

    private fun results(input: Flow<String>): Flow<String> = input
        .map { it.trim() }
        .distinctUntilChanged()
        .filter { it.isNotEmpty() }
        .flatMapLatest { text -> flow { emit(search(text)) }.catch { emit("error") } }

    private fun typing(vararg steps: Pair<String, Long>): Flow<String> = flow {
        for ((text, wait) in steps) {
            emit(text)
            delay(wait)
        }
    }

    @Test
    fun newerInputCancelsOlderSearch() = runTest {
        assertEquals(listOf("kot!"), results(typing("k" to 10, "kot" to 200)).toList())
        assertEquals(listOf("k", "kot"), started)
    }

    @Test
    fun skipsRepeatedAndBlankInput() = runTest {
        assertEquals(listOf("java!"), results(typing(" " to 200, "java" to 200, "java " to 200)).toList())
        assertEquals(listOf("java"), started)
    }

    @Test
    fun continuesAfterFailure() = runTest {
        assertEquals(listOf("error", "java!"), results(typing("bad" to 200, "java" to 200)).toList())
    }
}`, debug: '沒有收到資料時，確認有終端操作（collect、first、toList），以及 collect 之後的程式是否因熱流永不結束而無法執行。以 onEach 記錄每一步的值。', quiz: ['為什麼 catch 要放在 flatMapLatest 的內層？', ['語法規定', '放在外層會在第一次失敗後結束整個搜尋流程', '速度較快', '避免重複'], 1, '放在內層只處理單次查詢，後續輸入仍能運作。'] }
  }
};
