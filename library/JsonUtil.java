package miniProject.library;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Lightweight zero-dependency JSON builder and flat-object parser for the built-in HTTP server.
 */
public final class JsonUtil {

    private JsonUtil() {
    }

    public static String quote(String value) {
        if (value == null) {
            return "null";
        }
        StringBuilder sb = new StringBuilder(value.length() + 2);
        sb.append('"');
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            switch (c) {
                case '"':
                    sb.append("\\\"");
                    break;
                case '\\':
                    sb.append("\\\\");
                    break;
                case '\b':
                    sb.append("\\b");
                    break;
                case '\f':
                    sb.append("\\f");
                    break;
                case '\n':
                    sb.append("\\n");
                    break;
                case '\r':
                    sb.append("\\r");
                    break;
                case '\t':
                    sb.append("\\t");
                    break;
                default:
                    if (c < 0x20) {
                        sb.append(String.format("\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
            }
        }
        sb.append('"');
        return sb.toString();
    }

    /**
     * Parses a flat JSON object whose values are strings, numbers, booleans, or null.
     */
    public static Map<String, String> parseFlatObject(String json) {
        Map<String, String> result = new LinkedHashMap<>();
        if (json == null) {
            throw new IllegalArgumentException("Request body cannot be empty.");
        }
        String trimmed = json.trim();
        if (trimmed.isEmpty()) {
            return result;
        }
        Parser parser = new Parser(trimmed);
        parser.skipWhitespace();
        parser.expect('{');
        parser.skipWhitespace();
        if (parser.peek('}')) {
            parser.advance();
            parser.skipWhitespace();
            parser.expectEnd();
            return result;
        }

        while (true) {
            parser.skipWhitespace();
            String key = parser.readString();
            parser.skipWhitespace();
            parser.expect(':');
            parser.skipWhitespace();
            String value = parser.readScalarValue();
            result.put(key, value);
            parser.skipWhitespace();
            if (parser.peek(',')) {
                parser.advance();
            } else if (parser.peek('}')) {
                parser.advance();
                break;
            } else {
                throw new IllegalArgumentException("Expected ',' or '}' in JSON object.");
            }
        }

        parser.skipWhitespace();
        parser.expectEnd();
        return result;
    }

    private static final class Parser {
        private final String input;
        private int pos;

        Parser(String input) {
            this.input = input;
            this.pos = 0;
        }

        void skipWhitespace() {
            while (pos < input.length() && Character.isWhitespace(input.charAt(pos))) {
                pos++;
            }
        }

        boolean peek(char expected) {
            return pos < input.length() && input.charAt(pos) == expected;
        }

        void advance() {
            pos++;
        }

        void expect(char expected) {
            if (pos >= input.length() || input.charAt(pos) != expected) {
                throw new IllegalArgumentException("Expected '" + expected + "' at position " + pos);
            }
            pos++;
        }

        void expectEnd() {
            if (pos < input.length()) {
                throw new IllegalArgumentException("Unexpected trailing content at position " + pos);
            }
        }

        String readString() {
            expect('"');
            StringBuilder sb = new StringBuilder();
            while (pos < input.length()) {
                char c = input.charAt(pos++);
                if (c == '"') {
                    return sb.toString();
                }
                if (c == '\\') {
                    if (pos >= input.length()) {
                        throw new IllegalArgumentException("Unterminated escape sequence in JSON string.");
                    }
                    char esc = input.charAt(pos++);
                    switch (esc) {
                        case '"':
                        case '\\':
                        case '/':
                            sb.append(esc);
                            break;
                        case 'b':
                            sb.append('\b');
                            break;
                        case 'f':
                            sb.append('\f');
                            break;
                        case 'n':
                            sb.append('\n');
                            break;
                        case 'r':
                            sb.append('\r');
                            break;
                        case 't':
                            sb.append('\t');
                            break;
                        case 'u':
                            if (pos + 4 > input.length()) {
                                throw new IllegalArgumentException("Invalid unicode escape in JSON string.");
                            }
                            String hex = input.substring(pos, pos + 4);
                            sb.append((char) Integer.parseInt(hex, 16));
                            pos += 4;
                            break;
                        default:
                            throw new IllegalArgumentException("Invalid escape character '\\" + esc + "'.");
                    }
                } else {
                    sb.append(c);
                }
            }
            throw new IllegalArgumentException("Unterminated JSON string.");
        }

        String readScalarValue() {
            if (pos >= input.length()) {
                throw new IllegalArgumentException("Unexpected end of JSON value.");
            }
            char c = input.charAt(pos);
            if (c == '"') {
                return readString();
            }
            int start = pos;
            while (pos < input.length()) {
                char cur = input.charAt(pos);
                if (cur == ',' || cur == '}' || Character.isWhitespace(cur)) {
                    break;
                }
                pos++;
            }
            String token = input.substring(start, pos);
            if ("null".equals(token)) {
                return null;
            }
            if (token.isEmpty()) {
                throw new IllegalArgumentException("Empty value in JSON at position " + start);
            }
            return token;
        }
    }
}
