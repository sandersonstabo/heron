fn upper_half(bits: u32) -> u32 {
    return bits >> 16u;
}

fn pairs(limit: u32) -> u32 {
    var found = 0u;
    for (var a = 0u; a < limit; a += 1u) {
        for (var b = 0u; b < limit; b += 1u) {
            if b > a {
                break;
            }
            found += 1u;
        }
    }
    return found;
}
