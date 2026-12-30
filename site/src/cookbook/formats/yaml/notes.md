# Turn YAML into JSON

Read a list of jobs and print it as JSON.

All formats share the same `shape`, so a type that can be read from one can be written to any other. Here `Job` is described once and used by two.

Two modules that both give `encode` can be used side by side by giving one a name, as in `json.encode`.
