import pytest
from backend.app.parser.manager import parser_manager


def test_python_parsing():
    code = b"""
import sys
from os.path import join

class DataProcessor(BaseProcessor):
    \"\"\"Processes financial time series.\"\"\"
    def __init__(self, mode: str = "fast"):
        self.mode = mode

    def process(self, raw_data: bytes) -> dict:
        validated = self.validate(raw_data)
        return {"status": "ok", "size": len(validated)}

GLOBAL_PI = 3.14159
"""
    result = parser_manager.parse_code(code, "processor.py")
    assert result.language == "python"
    assert result.has_errors is False
    assert result.line_count > 10

    # Symbols check
    symbols_by_name = {s.name: s for s in result.symbols}
    assert "DataProcessor" in symbols_by_name
    assert symbols_by_name["DataProcessor"].kind == "class"
    assert symbols_by_name["DataProcessor"].docstring == "Processes financial time series."

    assert "process" in symbols_by_name
    assert symbols_by_name["process"].kind == "method"
    assert symbols_by_name["process"].return_type == "dict"
    assert symbols_by_name["process"].parent_name == "DataProcessor"

    # Relationships check
    rel_inherits = [r for r in result.relationships if r.relationship_type == "inherits"]
    assert any(r.target_name == "BaseProcessor" and r.source_name == "DataProcessor" for r in rel_inherits)

    rel_imports = [r for r in result.relationships if r.relationship_type == "imports"]
    assert any("join" in r.target_name for r in rel_imports)


def test_javascript_parsing():
    code = b"""
import axios from 'axios';

class ApiClient extends BaseClient {
    async fetchData(endpoint) {
        const res = await axios.get(endpoint);
        return res.data;
    }
}

const formatOutput = (data) => JSON.stringify(data);
"""
    result = parser_manager.parse_code(code, "client.js")
    assert result.language == "javascript"
    assert result.has_errors is False

    symbols = {s.name: s for s in result.symbols}
    assert "ApiClient" in symbols
    assert symbols["ApiClient"].kind == "class"
    assert "fetchData" in symbols
    assert symbols["fetchData"].kind == "method"
    assert "formatOutput" in symbols
    assert symbols["formatOutput"].kind == "function"

    # Inheritance
    inherits = [r for r in result.relationships if r.relationship_type == "inherits"]
    assert any("BaseClient" in r.target_name for r in inherits)


def test_typescript_parsing():
    code = b"""
import { Request, Response } from 'express';

export interface RouteHandler {
    handle(req: Request, res: Response): Promise<void>;
}

export type HandlerMap = Record<string, RouteHandler>;

export class Controller implements RouteHandler {
    async handle(req: Request, res: Response): Promise<void> {
        res.status(200);
    }
}
"""
    result = parser_manager.parse_code(code, "controller.ts")
    assert result.language == "typescript"
    symbols = {s.name: s for s in result.symbols}

    assert "RouteHandler" in symbols
    assert symbols["RouteHandler"].kind == "interface"
    assert "HandlerMap" in symbols
    assert symbols["HandlerMap"].kind == "type_alias"
    assert "Controller" in symbols
    assert symbols["Controller"].kind == "class"


def test_java_parsing():
    code = b"""
package org.codebase.memory;
import java.io.Serializable;
import java.util.List;

public class CodeIndexService extends BaseService implements Serializable {
    private int cacheSize = 100;

    public boolean indexProject(String projectId, List<String> files) {
        notifySubscribers(projectId);
        return true;
    }
}
"""
    result = parser_manager.parse_code(code, "CodeIndexService.java")
    assert result.language == "java"
    symbols = {s.name: s for s in result.symbols}

    assert "CodeIndexService" in symbols
    assert symbols["CodeIndexService"].kind == "class"
    assert "indexProject" in symbols
    assert symbols["indexProject"].kind == "method"
    assert symbols["indexProject"].return_type == "boolean"

    inherits = [r for r in result.relationships if r.relationship_type == "inherits"]
    assert any("BaseService" in r.target_name for r in inherits)
    assert any("Serializable" in r.target_name for r in inherits)


def test_c_parsing():
    code = b"""
#include <stdlib.h>
#include <string.h>

struct Vector2D {
    float x;
    float y;
};

float vector_magnitude(struct Vector2D* vec) {
    printf("calculating\n");
    return vec->x * vec->x + vec->y * vec->y;
}
"""
    result = parser_manager.parse_code(code, "math_utils.c")
    assert result.language == "c"
    symbols = {s.name: s for s in result.symbols}

    assert "vector_magnitude" in symbols
    assert symbols["vector_magnitude"].kind == "function"
    assert symbols["vector_magnitude"].return_type == "float"
    assert "Vector2D" in symbols

    calls = [r for r in result.relationships if r.relationship_type == "calls"]
    assert any(r.target_name == "printf" for r in calls)


def test_cpp_parsing():
    code = b"""
#include <iostream>
#include <memory>

namespace ai {
    class NeuralLayer : public ILayer {
    public:
        int forward(const std::vector<float>& input) {
            computeWeights(input);
            return 1;
        }
    };
}
"""
    result = parser_manager.parse_code(code, "neural.cpp")
    assert result.language == "cpp"
    symbols = {s.name: s for s in result.symbols}

    assert "NeuralLayer" in symbols
    assert symbols["NeuralLayer"].kind == "class"
    assert "forward" in symbols
    assert symbols["forward"].kind == "method"

    inherits = [r for r in result.relationships if r.relationship_type == "inherits"]
    assert any("ILayer" in r.target_name for r in inherits)


def test_sql_parsing():
    code = b"""
CREATE TABLE repositories (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    organization_id VARCHAR(36) REFERENCES organizations(id)
);

CREATE VIEW active_repos AS
SELECT id, name FROM repositories;
"""
    result = parser_manager.parse_code(code, "schema.sql")
    assert result.language == "sql"
    symbols = {s.name: s for s in result.symbols}

    assert "repositories" in symbols
    assert symbols["repositories"].kind == "table"
    assert "active_repos" in symbols
    assert symbols["active_repos"].kind == "view"

    refs = [r for r in result.relationships if r.relationship_type == "references"]
    assert any("organizations" in r.target_name for r in refs)
