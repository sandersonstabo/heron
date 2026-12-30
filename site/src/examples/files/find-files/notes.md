# Find files by name

List all text files in a folder and in the folders inside it.

`folder_entries` gives the names in one folder with what each one is. `files_below` calls itself for every `Folder` it meets.

In the pattern, `*` stands for part of a name and `**` for any number of folders, also none.

A `Link` is skipped, so a link that points back up cannot send the program round in circles. Quote the pattern in the shell, or the shell fills it in itself.
