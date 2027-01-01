create virtual table temp.words using fts5(title, tokenize = 'trigram');
insert into words (rowid, title) select id, title from notes;
insert into notes (title, price)
select 'found ' || rowid, bm25(words) < 0 from words where words match 'ell';
