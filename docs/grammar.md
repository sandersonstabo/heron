# Heron grammar

Source is UTF-8. A definition starts in column one and continues over every following indented or blank line. A file can therefore be split into definitions by looking at line starts alone. No token may contain a line break.

Inside a definition, a line indented by two spaces starts a rule or a claim. A deeper line continues the one before it.

Names that start with a capital are types or tags. All other names are values. In type position a capital name is a type, and elsewhere it is a tag.

```ebnf
file        = { header } , { definition } ;
header      = "gives" , names
            | "use" , source , [ "as" , name ] , [ "(" , names , ")" ] ;
source      = name | ( "." | ".." ) , "/" , step , { "/" , step } | text ;
step        = name | ".." ;

definition  = signature | value | data | test ;
data        = Name , { name } , "=" , summand , { "⊎" , summand } ;
summand     = Name , { type-atom } ;
value       = name , "=" , expr ;
signature   = name , ":" , type , { claim | rule } ;
claim       = "□" , expr ;
test        = "test" , name , { expr , ( "↦" | "✗" ) , expr } ;

type        = [ "∀" , { Name } , "." ] , arrow ;
arrow       = product , [ ( "→" | "⇀" | "⇝" | "⇝¹" ) , product , rows ] ;
rows        = [ "✗" , product ] , [ "needs" , names ] ;
product     = type-app , { "×" , type-app } ;
type-app    = Name , { type-atom } | type-atom ;
type-atom   = Name | "𝟙" | "𝟘" | "(" , type , ")" ;

rule        = function-rule | start | transition ;
function-rule = patterns , ( "↦" | "✗" ) , expr , [ guard ] , [ locals ] ;
start       = expr ;
transition  = [ pattern ] , "?" , pattern , { action } , [ guard ] , [ locals ] ;
action      = "!" , expr , [ "@" , name ] | "⇒" , ( expr | "⊣" ) | "↩" , expr | "✗" , expr ;
guard       = "when" , expr ;
locals      = "where" , local , { "," , local } ;
local       = pattern , "=" , expr ;

patterns    = pattern , { "," , pattern } ;
pattern     = pattern-app , [ "∷" , pattern ] , [ "∈" , expr ] ;
pattern-app = Name , { pattern-atom } | pattern-atom ;
pattern-atom = name | Name | "_" | "⊣" | literal
            | "(" , patterns , ")" | "[" , [ patterns ] , "]" ;

expr        = pipe ;
pipe        = compose , { "▷" , compose } ;
compose     = implies , { ( "⨟" | "∥" ) , implies } ;
implies     = or , [ "⊃" , implies ] ;
or          = and , { "∨" , and } ;
and         = compare , { "∧" , compare } ;
compare     = cons , [ ( "=" | "≠" | "<" | "≤" | ">" | "≥" | "∈" | "∉" ) , cons ] ;
cons        = sum , [ ( "∷" | "⧺" ) , cons ] ;
sum         = term , { ( "+" | "-" | "∪" ) , term } ;
term        = range , { ( "*" | "/" | "mod" ) , range } ;
range       = prefix , [ "‥" , prefix ] ;
prefix      = [ "¬" | "#" | "-" ] , apply ;
apply       = atom , { atom } ;
atom        = name , { "." , name } | Name | literal | guest
            | "(" , expr , { "," , expr } , ")"
            | "(" , function-rule , { ";" , function-rule } , ")"
            | "[" , [ expr , { "," , expr } ] , "]" ;
guest       = name , [ name ] , "⟦" , { raw | "⟨" , expr , "⟩" } , "⟧" ;
literal     = integer | float | text | character ;
```

Every action starts with its own mark, so a rule may hold several. A parenthesis opens a choice when it contains `↦` or `✗` at its own depth.

## Plain spellings

The formatter rewrites the left column to the right one. Any other symbol outside text is an error.

| Plain | Symbol | Plain | Symbol |
|---|---|---|---|
| `->` | `→` | `-/>` | `⇀` |
| `~>` | `⇝` | `\|->` | `↦` |
| `=>` | `⇒` | `<~` | `↩` |
| `\|>` | `▷` | `>>` | `⨟` |
| `\|\|` | `∥` | `::` | `∷` |
| `++` | `⧺` | `..` | `‥` |
| `/=` | `≠` | `<=`, `>=` | `≤`, `≥` |
| `~>1` | `⇝¹` | `-\|` | `⊣` |
