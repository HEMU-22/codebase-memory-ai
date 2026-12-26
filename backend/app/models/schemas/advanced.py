from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class DependencyPathNode(BaseModel):
    file_path: str
    symbol_name: Optional[str] = None
    relationship_type: str
    line_number: Optional[int] = None


class ImpactRadarResponse(BaseModel):
    target_identifier: str
    target_type: str  # 'file' | 'symbol'
    impact_level: str  # 'Low' | 'Medium' | 'High'
    total_dependents: int
    directly_dependent_files: List[str]
    indirectly_dependent_files: List[str]
    dependency_paths: List[DependencyPathNode]
    summary: str


class ArchitecturalLayer(BaseModel):
    name: str  # 'Frontend' | 'Backend / API' | 'Database' | 'Core / Utilities' | 'Models'
    file_count: int
    detected_files: List[str]
    description: str


class ProjectXRayResponse(BaseModel):
    project_id: str
    layers: List[ArchitecturalLayer]
    key_relationships: List[Dict[str, Any]]
    detected_frameworks: List[str]
    total_files: int


class OnboardingFlowStep(BaseModel):
    step: int
    title: str
    category: str
    file_path: str
    line_range: Optional[str] = None
    explanation: str


class OnboardingGuideResponse(BaseModel):
    project_id: str
    project_name: str
    level: str  # 'Beginner' | 'Advanced'
    high_level_intro: str
    entry_points: List[str]
    key_directories: List[Dict[str, str]]
    guided_path: List[OnboardingFlowStep]


class CodeHealthMetricsResponse(BaseModel):
    project_id: str
    maintainability_index: float
    total_files: int
    total_lines: int
    complex_functions: List[Dict[str, Any]]
    potential_duplicate_symbols: List[Dict[str, Any]]
    security_issue_count: int
    test_coverage_percentage: Optional[float] = None
    recommendations: List[str]
    coverage_available: bool


class MultilingualExplanationRequest(BaseModel):
    project_id: str
    file_path: str
    symbol_name: Optional[str] = None
    language: str = Field(default="english", description="'english' | 'telugu'")
    level: str = Field(default="intermediate", description="'beginner' | 'intermediate' | 'expert'")


class MultilingualExplanationResponse(BaseModel):
    file_path: str
    symbol_name: Optional[str] = None
    language: str
    level: str
    explanation: str
    preserved_code_snippet: str
    source_citation: str


class PreChangeRiskAssessment(BaseModel):
    target: str
    target_type: str
    risk_level: str  # 'Low' | 'Medium' | 'High' | 'Critical'
    affected_files: List[str]
    affected_symbols: List[str]
    risk_factors: List[str]
    suggested_verification_steps: List[str]
    tests_executed: bool = False


class ProjectDocumentationResponse(BaseModel):
    project_id: str
    project_name: str
    doc_type: str
    markdown_content: str
    total_symbols_documented: int
    total_files_covered: int
    generated_at: str
