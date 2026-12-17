# Desktop command v1

Call `invoke<string>("app_version_v1", {})` to read the installed application version. The request has no fields. A successful response is a JSON string such as `"0.1.0"`. The command has no domain errors. Handle rejected IPC calls by displaying a connection error. Breaking changes require a new command name.
