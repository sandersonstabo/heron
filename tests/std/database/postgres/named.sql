BadgeRow | select p.id, b.label from person p left join badge b on b.owner = p.id where p.id >= $1 and p.name = $2;
