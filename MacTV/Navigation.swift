struct Navigation {
    private(set) var index = 0
    private var previous = 0
    mutating func focus(_ item: Int) {
        index = item
        if item < 5 { previous = item }
    }
    mutating func move(_ key: String) {
        let upper = index < 5
        switch key {
        case "left": focus(max(upper ? 0 : 5, index - 1))
        case "right": focus(min(upper ? 4 : 7, index + 1))
        case "down" where upper: focus(5 + index / 2)
        case "up" where !upper: focus(previous / 2 == index - 5 ? previous : (index - 5) * 2)
        default: break
        }
    }
}
